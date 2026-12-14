import { SECTIONS, LEVELS, TYPES } from './config.mjs';
import { createRng, deriveSeed, makeCode, makeDrillCode, parseCode } from './rng.mjs';
import { generateInstructions } from './gen-instructions.mjs';
import { generateFiguralAnalogy } from './gen-figural-analogy.mjs';
import { generateMatrix } from './gen-matrix.mjs';
import { generateQuant } from './gen-quant.mjs';

const BY_TYPE = {
  instructions: generateInstructions,
  'figural-analogy': generateFiguralAnalogy,
  matrix: generateMatrix,
  quant: generateQuant,
};

/** Generates one question of the given type. Throws for an unknown type. */
export function generate(type, level, rng) {
  const fn = Object.hasOwn(BY_TYPE, type) ? BY_TYPE[type] : null;
  if (!fn) throw new Error(`Unknown question type: ${type}`);
  return fn(level, rng);
}

/** Test-mode question: type comes from the section, seed from run seed and position. */
export function generateAt(runSeed, sectionIndex, questionIndex, level) {
  const q = generate(SECTIONS[sectionIndex].id, level, createRng(deriveSeed(runSeed, sectionIndex, questionIndex)));
  q.code = makeCode(runSeed, sectionIndex, questionIndex, level);
  return q;
}

/** Drill-mode question: type comes from TYPES. */
export function generateDrill(seed, typeIndex, level) {
  const q = generate(TYPES[typeIndex], level, createRng(seed));
  q.code = makeDrillCode(seed, typeIndex, level);
  return q;
}

/** Rebuilds a question from its code. Returns null for malformed or out-of-range codes. */
export function generateByCode(code) {
  const p = parseCode(code);
  if (!p) return null;
  if (p.level < LEVELS.min || p.level > LEVELS.max) return null;
  if (p.kind === 'drill') {
    if (p.typeIndex >= TYPES.length) return null;
    return generateDrill(p.seed, p.typeIndex, p.level);
  }
  if (p.sectionIndex >= SECTIONS.length || p.questionIndex > 99) return null;
  return generateAt(p.runSeed, p.sectionIndex, p.questionIndex, p.level);
}
