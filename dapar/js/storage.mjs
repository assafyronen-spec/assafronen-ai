/**
 * History of finished test runs, kept in a store with the localStorage API.
 * Every method swallows storage errors: a missing, blocked, or full store
 * means history is silently skipped, never a thrown error.
 *
 * @typedef {{ date:string, seed:number, overall:number,
 *   sections:{ id:string, score:number, correct:number, seconds:number }[],
 *   codes:string[] }} Run
 */

const KEY = 'dapar.history.v1';
const MAX_RUNS = 50;

/**
 * Resolve the store without letting an accessor failure escape. An explicit
 * argument wins (null means "no store"); only an omitted argument reads
 * globalThis.localStorage, which may throw when storage is blocked.
 */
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
export function createHistory(storeArg) {
  const store = resolveStore(storeArg);

  function read() {
    try {
      if (!store) return [];
      const raw = store.getItem(KEY);
      if (raw == null) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  return {
    /** @returns {Run[]} newest first, a fresh array on every call */
    list() {
      return read();
    },
    /** @param {Run} run */
    add(run) {
      try {
        if (!store) return;
        const runs = [run, ...read()].slice(0, MAX_RUNS);
        store.setItem(KEY, JSON.stringify(runs));
      } catch {
        /* storage unavailable or full: skip silently */
      }
    },
    clear() {
      try {
        if (!store) return;
        store.removeItem(KEY);
      } catch {
        /* storage unavailable: nothing to clear */
      }
    },
  };
}
