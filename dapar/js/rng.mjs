// Seeded randomness and question codes. Pure: no DOM access.

/** mulberry32: small deterministic 32-bit PRNG. */
export function createRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    pick(arr) {
      return arr[Math.floor(next() * arr.length)];
    },
    shuffle(arr) {
      const out = arr.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
  };
}

/** Mixes run seed, section and question index into a distinct per-question seed. */
export function deriveSeed(runSeed, sectionIndex, questionIndex) {
  let h = (runSeed ^ Math.imul(sectionIndex + 1, 0x9e3779b1) ^ Math.imul(questionIndex + 1, 0x85ebca77)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Test-mode question code, e.g. DP-k3f9z-207-4. */
export function makeCode(runSeed, sectionIndex, questionIndex, level) {
  return `DP-${runSeed.toString(36)}-${sectionIndex}${String(questionIndex).padStart(2, '0')}-${level}`;
}

/** Drill-mode question code, e.g. DP-9q1x-D2-3. */
export function makeDrillCode(seed, typeIndex, level) {
  return `DP-${seed.toString(36)}-D${typeIndex}-${level}`;
}

/** Parses a code made by makeCode or makeDrillCode. Returns null for anything else. */
export function parseCode(code) {
  const m = /^DP-([0-9a-z]+)-(?:D(\d)|(\d)(\d{2}))-(\d)$/.exec(String(code));
  if (!m) return null;
  const seed = parseInt(m[1], 36);
  const level = Number(m[5]);
  if (m[2] !== undefined) {
    return { kind: 'drill', seed, typeIndex: Number(m[2]), level };
  }
  return {
    kind: 'test',
    runSeed: seed,
    sectionIndex: Number(m[3]),
    questionIndex: Number(m[4]),
    level,
  };
}

/** Fresh 32-bit seed for a new run. */
export function randomSeed() {
  return (Date.now() ^ Math.floor(Math.random() * 0x100000000)) >>> 0;
}
