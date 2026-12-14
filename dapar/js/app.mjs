// Hash router and view mounting for the Dapar practice page.
import { createHistory } from './storage.mjs';
import { createProfiles } from './profiles.mjs';
import * as home from './views/home.mjs';
import * as test from './views/test.mjs';
import * as drill from './views/drill.mjs';
import * as results from './views/results.mjs';
import * as history from './views/history.mjs';
import * as picker from './views/picker.mjs';
import * as progress from './views/progress.mjs';

const ROUTES = {
  '': home, '#home': home, '#test': test, '#drill': drill,
  '#results': results, '#history': history, '#picker': picker, '#progress': progress,
};

const ctx = {
  history: createHistory(),
  navigate(hash) { location.hash = hash; },
  /**
   * Like navigate, but replaces the current history entry, so Back does not return to a page
   * that only redirects. The hashchange it fires goes through route() as usual.
   */
  replace(hash) { location.replace(hash.startsWith('#') ? hash : '#' + hash); },
  lastResult: null,
  profiles: createProfiles(),
  /** Session-only practicer when storage is blocked: { name: 'Guest' } or null. */
  guest: null,
  /** Re-render the current view (used when the hash does not change). */
  refresh() { mount(ROUTES[location.hash.split('?')[0]] || home); },
};
ctx.profiles.migrateHistory(ctx.history);

const root = document.getElementById('app');
const about = document.getElementById('about');
let active = null;
let currentHash = location.hash;
let ignoreHashChange = false;

const LEAVE_TEXT = 'Leave the test? Your progress will not be saved.';

/** @param {{render:(root:HTMLElement, ctx:object)=>void, unmount?:()=>void, onKey?:(key:string)=>void, canLeave?:()=>boolean}} view */
export function mount(view) {
  if (active && typeof active.unmount === 'function') active.unmount();
  active = view;
  root.replaceChildren();
  view.render(root, ctx);
}

function route() {
  const hash = location.hash;
  if (ignoreHashChange) { ignoreHashChange = false; return; }
  if (hash !== currentHash && active && typeof active.canLeave === 'function' && !active.canLeave()) {
    if (!window.confirm(LEAVE_TEXT)) {
      // Put the old hash back without remounting; the hashchange this causes is ignored.
      ignoreHashChange = true;
      location.hash = currentHash;
      return;
    }
  }
  currentHash = hash;
  if (hash === '#about') {
    if (active && typeof active.unmount === 'function') active.unmount();
    active = null;
    root.replaceChildren();
    root.hidden = true;
    about.hidden = false;
    document.title = 'About - Dapar practice';
    window.scrollTo(0, 0);
    return;
  }
  about.hidden = true;
  root.hidden = false;
  document.title = 'Dapar practice test in English, free and unofficial';
  mount(ROUTES[hash.split('?')[0]] || home);
  window.scrollTo(0, 0);
}

document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (active && typeof active.onKey === 'function') active.onKey(e.key, e);
});

window.addEventListener('hashchange', route);
route();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/dapar/sw.js', { scope: '/dapar/' }).catch(() => {});
  });
}
