// Fixed test-mode structure and scoring constants for the Dapar practice simulator.

export const SECTIONS = [
  { id: 'instructions', title: 'Following instructions', count: 15, minutes: 8, options: 5, targetSeconds: 32 },
  { id: 'figural-analogy', title: 'Figural analogies', count: 15, minutes: 8, options: 4, targetSeconds: 32 },
  { id: 'matrix', title: 'Figural reasoning', count: 15, minutes: 8, options: 4, targetSeconds: 32 },
  { id: 'quant', title: 'Quantitative reasoning', count: 15, minutes: 10, options: 5, targetSeconds: 40 },
];

export const LEVELS = { min: 1, max: 5, start: 3 };

export const SCORING = { maxPoints: 72, minCorrect: 3 };

export const TYPES = ['instructions', 'figural-analogy', 'matrix', 'quant'];
