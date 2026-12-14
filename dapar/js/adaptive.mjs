// Adaptive level stepping for test mode. Pure, no DOM.
import { LEVELS } from './config.mjs';

/** One level higher on a correct answer, one level lower otherwise, clamped to the level range. */
export function nextLevel(level, correct) {
  const next = correct ? level + 1 : level - 1;
  return Math.min(LEVELS.max, Math.max(LEVELS.min, next));
}

/** Levels a perfect run meets for a section of `count` questions: start, +1 each time, then the max. */
export function idealRamp(count) {
  const ramp = [];
  let level = LEVELS.start;
  for (let i = 0; i < count; i++) {
    ramp.push(level);
    level = nextLevel(level, true);
  }
  return ramp;
}
