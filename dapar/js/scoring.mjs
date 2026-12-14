// Section and overall score estimates. Pure, no DOM.
import { SCORING } from './config.mjs';

/** Sum of the levels of the correctly answered questions. */
export function sectionPoints(answers) {
  return answers.reduce((sum, a) => (a.correct ? sum + a.level : sum), 0);
}

/** 1 to 9. Fewer than minCorrect correct answers scores 1; otherwise round(1 + 8 * points / maxPoints). */
export function sectionScore(answers) {
  const correct = answers.filter(a => a.correct).length;
  if (correct < SCORING.minCorrect) return 1;
  const raw = Math.round(1 + 8 * sectionPoints(answers) / SCORING.maxPoints);
  return Math.min(9, Math.max(1, raw));
}

/** Mean of the section scores, rounded to a whole number, times 10 (10 to 90). */
export function overallScore(sectionScores) {
  const mean = sectionScores.reduce((a, b) => a + b, 0) / sectionScores.length;
  return Math.round(mean) * 10;
}
