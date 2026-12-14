/**
 * Per-name progress profiles, kept in a store with the localStorage API.
 * Every method swallows storage errors: a missing, blocked, or full store
 * means nothing is kept, never a thrown error.
 *
 * @typedef {{ t:number, type:'instructions'|'figural-analogy'|'matrix'|'quant',
 *   level:number, correct:boolean, mode:'drill'|'test' }} Answer
 * @typedef {{ id:string, name:string, created:number, log:Answer[], tests:object[] }} Person
 */

const KEY = 'dapar.profiles.v1';
const PROBE = 'dapar.probe';
const FORMAT = 'dapar-profile-v1';
const MAX_LOG = 5000;
const MAX_TESTS = 50;
const MAX_NAME = 30;

function resolveStore(s) {
  if (s !== undefined) return s;
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * @param {{getItem:(k:string)=>string|null, setItem:(k:string,v:string)=>void, removeItem:(k:string)=>void}|null} [storeArg]
 */
export function createProfiles(storeArg) {
  const store = resolveStore(storeArg);

  let available = false;
  try {
    if (store) {
      store.setItem(PROBE, '1');
      store.removeItem(PROBE);
      available = true;
    }
  } catch {
    available = false;
  }

  /** Runs remembered by migrateHistory until the first add. */
  let pendingRuns = null;
  let pendingHistory = null;

  function read() {
    try {
      if (!store) return { active: null, people: [] };
      const raw = store.getItem(KEY);
      if (raw == null) return { active: null, people: [] };
      const d = JSON.parse(raw);
      if (!d || typeof d !== 'object' || !Array.isArray(d.people)) return { active: null, people: [] };
      const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
      const people = d.people
        .filter((x) => isObj(x) && typeof x.id === 'string' && typeof x.name === 'string')
        .map((x) => ({
          ...x,
          log: Array.isArray(x.log) ? x.log.filter(isObj) : [],
          tests: Array.isArray(x.tests) ? x.tests.filter(isObj) : [],
        }));
      const active = typeof d.active === 'string' && people.some((x) => x.id === d.active) ? d.active : null;
      return { active, people };
    } catch {
      return { active: null, people: [] };
    }
  }

  function write(data) {
    try {
      if (!store) return false;
      store.setItem(KEY, JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  }

  function copy(x) {
    return JSON.parse(JSON.stringify(x));
  }

  function mutate(id, fn) {
    try {
      const data = read();
      const p = data.people.find((x) => x.id === id);
      if (!p) return;
      fn(p);
      write(data);
    } catch {
      /* storage unavailable or full: skip silently */
    }
  }

  function newId() {
    return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  return {
    available,
    /** @returns {Person[]} fresh copies */
    people() {
      return copy(read().people);
    },
    /** @returns {Person|null} */
    active() {
      const d = read();
      const p = d.people.find((x) => x.id === d.active);
      return p ? copy(p) : null;
    },
    setActive(id) {
      try {
        const d = read();
        d.active = d.people.some((x) => x.id === id) ? id : null;
        write(d);
      } catch {
        /* skip */
      }
    },
    add(name) {
      const n = String(name ?? '').trim();
      if (n.length === 0) return { error: 'empty' };
      if (n.length > MAX_NAME) return { error: 'too_long' };
      const d = read();
      const lower = n.toLowerCase();
      if (d.people.some((p) => String(p.name).toLowerCase() === lower)) return { error: 'duplicate' };
      const person = { id: newId(), name: n, created: Date.now(), log: [], tests: [] };
      if (pendingRuns) person.tests = pendingRuns.slice(0, MAX_TESTS);
      d.people.push(person);
      if (write(d) && pendingRuns) {
        try {
          pendingHistory.clear();
        } catch {
          /* skip */
        }
        pendingRuns = null;
        pendingHistory = null;
      }
      return copy(person);
    },
    remove(id) {
      try {
        const d = read();
        d.people = d.people.filter((p) => p.id !== id);
        if (d.active === id) d.active = null;
        write(d);
      } catch {
        /* skip */
      }
    },
    /** @param {Answer[]} answers */
    record(id, answers) {
      mutate(id, (p) => {
        p.log = [...(p.log || []), ...answers].slice(-MAX_LOG);
      });
    },
    addTest(id, run) {
      mutate(id, (p) => {
        p.tests = [run, ...(p.tests || [])].slice(0, MAX_TESTS);
      });
    },
    exportPerson(id) {
      const p = read().people.find((x) => x.id === id);
      return JSON.stringify({ format: FORMAT, name: p ? p.name : '', log: p ? p.log : [], tests: p ? p.tests : [] });
    },
    importInto(id, json) {
      let src;
      try {
        src = JSON.parse(json);
      } catch {
        return { error: 'invalid' };
      }
      if (!src || src.format !== FORMAT || !Array.isArray(src.log) || !Array.isArray(src.tests)) {
        return { error: 'invalid' };
      }
      let added = 0;
      let addedTests = 0;
      const isObj = (x) => x !== null && typeof x === 'object';
      // Two answers can share a timestamp, so a duplicate is a full-entry match, counted per copy.
      const keyOf = (a) => `${a.t}|${a.type}|${a.level}|${a.correct}|${a.mode}`;
      const validTest = (r) => isObj(r) && typeof r.date === 'string'
        && Array.isArray(r.sections) && r.sections.every(isObj);
      mutate(id, (p) => {
        const have = new Map();
        for (const a of p.log || []) have.set(keyOf(a), (have.get(keyOf(a)) || 0) + 1);
        const fresh = [];
        for (const a of src.log) {
          if (!isObj(a) || typeof a.t !== 'number') continue;
          const k = keyOf(a);
          const n = have.get(k) || 0;
          if (n > 0) { have.set(k, n - 1); continue; }
          fresh.push(a);
        }
        added = fresh.length;
        p.log = [...(p.log || []), ...fresh].sort((x, y) => x.t - y.t).slice(-MAX_LOG);
        const dates = new Set((p.tests || []).map((r) => r.date));
        const freshTests = [];
        for (const r of src.tests) {
          if (!validTest(r) || dates.has(r.date)) continue;
          dates.add(r.date);
          freshTests.push(r);
        }
        addedTests = freshTests.length;
        p.tests = [...(p.tests || []), ...freshTests]
          .sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : 0))
          .slice(0, MAX_TESTS);
      });
      return { added, addedTests };
    },
    /** Number of old unnamed runs waiting for the first name (0 when none). */
    pendingTests() {
      return Array.isArray(pendingRuns) ? pendingRuns.length : 0;
    },
    migrateHistory(history) {
      try {
        if (read().people.length > 0) return;
        const runs = history.list();
        if (!Array.isArray(runs) || runs.length === 0) return;
        pendingRuns = runs;
        pendingHistory = history;
      } catch {
        /* skip */
      }
    },
  };
}
