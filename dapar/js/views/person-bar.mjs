// The "Practicing as NAME · switch" line shown above practice pages.
import { el } from './question-dom.mjs';

/**
 * Name of whoever is practicing: the session guest when set (it wins, because a full store
 * can keep an old active person it cannot clear), else the active person, else null.
 */
export function practicingName(ctx) {
  if (ctx.guest) return ctx.guest.name;
  const p = ctx.profiles && ctx.profiles.active();
  return p ? p.name : null;
}

/** Id to record answers under: null for a guest or when nobody is active. */
export function ownerOf(ctx) {
  if (ctx.guest) return null;
  const p = ctx.profiles && ctx.profiles.active();
  return p ? p.id : null;
}

/** @returns {HTMLElement|null} null when nobody is active and there is no guest. */
export function personBar(ctx) {
  const name = practicingName(ctx);
  if (name === null) return null;
  const bar = el('p', 'person-bar');
  // A plain link: the router confirms before a running test is dropped, and the picker sets who is next.
  const sw = el('a', 'person-switch', 'switch');
  sw.href = '#picker';
  sw.setAttribute('aria-label', 'Switch who is practicing');
  bar.append('Practicing as ', el('strong', null, name), ' · ', sw);
  return bar;
}
