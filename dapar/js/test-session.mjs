// Pure test-mode state machine. No DOM, no timers: all time comes from the injected now().
import { SECTIONS, LEVELS } from './config.mjs';
import { nextLevel } from './adaptive.mjs';
import { generateAt } from './generators.mjs';
import { sectionScore, overallScore } from './scoring.mjs';

/**
 * @param {number} seed run seed; every question derives from it and its position
 * @param {() => number} [now] clock in milliseconds
 */
export function createSession(seed, now = Date.now) {
  let phase = 'intro';
  let sectionIndex = 0;
  let questionIndex = 0;
  let level = LEVELS.start;
  let question = null;
  let selected = null;
  let deadline = 0;
  let questionStart = 0;
  let remainingMs = SECTIONS[0].minutes * 60000;
  let finishedAt = 0;
  /** @type {{ sectionIndex:number, question:object, code:string, level:number, selected:number|null, correct:boolean, ms:number, shown:boolean }[]} */
  const records = [];

  function state() {
    return { phase, sectionIndex, questionIndex, level, question, remainingMs, selected };
  }

  function startSection() {
    if (phase !== 'intro' && phase !== 'break') return;
    const t = now();
    deadline = t + SECTIONS[sectionIndex].minutes * 60000;
    remainingMs = deadline - t;
    questionIndex = 0;
    level = LEVELS.start;
    selected = null;
    question = generateAt(seed, sectionIndex, 0, level);
    questionStart = t;
    phase = 'question';
  }

  function select(index) {
    if (phase !== 'question') return;
    if (!Number.isInteger(index) || index < 0 || index >= question.options.length) return;
    selected = index;
  }

  function record(q, lvl, sel, ms, shown = true) {
    const correct = sel !== null && sel === q.correctIndex;
    records.push({ sectionIndex, question: q, code: q.code, level: lvl, selected: sel, correct, ms: Math.max(0, ms), shown });
    return correct;
  }

  function endSection() {
    question = null;
    selected = null;
    if (sectionIndex < SECTIONS.length - 1) {
      sectionIndex += 1;
      questionIndex = 0;
      level = LEVELS.start;
      remainingMs = SECTIONS[sectionIndex].minutes * 60000;
      phase = 'break';
    } else {
      remainingMs = 0;
      finishedAt = now();
      phase = 'done';
    }
  }

  function confirm() {
    if (phase !== 'question' || selected === null) return;
    const t = now();
    if (t >= deadline) { tick(); return; }
    const correct = record(question, level, selected, t - questionStart);
    level = nextLevel(level, correct);
    selected = null;
    if (questionIndex + 1 >= SECTIONS[sectionIndex].count) { endSection(); return; }
    questionIndex += 1;
    question = generateAt(seed, sectionIndex, questionIndex, level);
    questionStart = t;
    remainingMs = deadline - t;
  }

  function tick() {
    if (phase !== 'question') return;
    remainingMs = Math.max(0, deadline - now());
    if (remainingMs > 0) return;
    // Time is up: the shown question (even with a selection) and every later one count as unanswered.
    const count = SECTIONS[sectionIndex].count;
    record(question, level, null, deadline - questionStart);
    level = nextLevel(level, false);
    for (let i = questionIndex + 1; i < count; i++) {
      record(generateAt(seed, sectionIndex, i, level), level, null, 0, false);
      level = nextLevel(level, false);
    }
    questionIndex = count - 1;
    endSection();
  }

  function result() {
    if (phase !== 'done') throw new Error('The test is not finished yet.');
    const sections = SECTIONS.map((s, i) => {
      const rs = records.filter(r => r.sectionIndex === i);
      return {
        id: s.id,
        score: sectionScore(rs.map(r => ({ level: r.level, correct: r.correct }))),
        correct: rs.filter(r => r.correct).length,
        seconds: Math.round(rs.reduce((sum, r) => sum + r.ms, 0) / 1000),
      };
    });
    return {
      date: new Date(finishedAt).toISOString(),
      seed,
      overall: overallScore(sections.map(s => s.score)),
      sections,
      codes: records.map(r => r.code),
      review: records.map(r => ({
        sectionIndex: r.sectionIndex, question: r.question, selected: r.selected,
        correct: r.correct, seconds: Math.round(r.ms / 100) / 10, code: r.code, shown: r.shown,
      })),
    };
  }

  return { state, startSection, select, confirm, tick, result };
}
