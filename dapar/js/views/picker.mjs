// Name picker: choose who is practicing, add a name, remove a name.
import { el } from './question-dom.mjs';

const ERRORS = {
  empty: 'Type a name',
  too_long: 'Up to 30 characters',
  duplicate: 'That name is already here',
};

/** Pure: what the picker shows. */
export function pickerModel(profiles) {
  const d = profiles.active();
  return {
    available: profiles.available,
    people: profiles.people().map((p) => ({ id: p.id, name: p.name })),
    activeId: d ? d.id : null,
    pending: typeof profiles.pendingTests === 'function' ? profiles.pendingTests() : 0,
  };
}

/** Pure: the line under the heading for a picker model, or '' for none. */
export function pickerNotice(model) {
  if (!model.available) {
    return model.people.length > 0
      ? 'Saving is blocked or full in this browser, so progress will not be kept.'
      : 'This browser blocks saving, so progress will not be kept.';
  }
  if (model.people.length === 0 && model.pending > 0) {
    return `Your ${model.pending} saved ${model.pending === 1 ? 'test' : 'tests'} will move to the first name you add.`;
  }
  return '';
}

/** Pure: the message shown under the field for an add() error code. */
export function pickerError(code) {
  return ERRORS[code] || '';
}

function goHome(ctx) {
  if (typeof location !== 'undefined' && location.hash === '#home' && typeof ctx.refresh === 'function') ctx.refresh();
  else ctx.navigate('#home');
}

function build(ctx) {
  const model = pickerModel(ctx.profiles);
  const box = el('section', 'picker');
  const h = el('h2', null, 'Who is practicing?');
  h.tabIndex = -1;
  box.append(h);

  const notice = pickerNotice(model);
  if (!model.available) {
    box.append(el('p', null, notice));
    const go = el('button', 'btn-primary', 'Continue without saving');
    go.type = 'button';
    go.addEventListener('click', () => {
      // May silently fail on a full store; the guest wins over a stale active person anyway.
      ctx.profiles.setActive(null);
      ctx.guest = { name: 'Guest' };
      goHome(ctx);
    });
    box.append(go);
    return { box, focus: go };
  }
  if (notice) box.append(el('p', 'meta', notice));

  if (model.people.length > 0) {
    const list = el('ul', 'picker-list');
    for (const p of model.people) {
      const li = el('li', 'picker-item');
      const b = el('button', 'picker-name', p.name);
      b.type = 'button';
      if (!ctx.guest && p.id === model.activeId) {
        b.setAttribute('aria-current', 'true');
        b.append(el('span', 'picker-current', ' (current)'));
      }
      b.addEventListener('click', () => {
        ctx.profiles.setActive(p.id);
        ctx.guest = null;
        goHome(ctx);
      });
      const rm = el('button', 'link-btn', 'Remove');
      rm.type = 'button';
      rm.setAttribute('aria-label', `Remove ${p.name}`);
      rm.addEventListener('click', () => {
        if (window.confirm(`Remove ${p.name} and all their progress? This cannot be undone.`)) {
          ctx.profiles.remove(p.id);
          rebuild(box, ctx);
        }
      });
      li.append(b, rm);
      list.append(li);
    }
    box.append(list);
  }

  const form = el('form', 'picker-add');
  form.noValidate = true;
  const label = el('label', 'picker-label', 'Add a name');
  const input = el('input', 'picker-input');
  input.type = 'text';
  input.id = 'picker-name';
  input.autocomplete = 'off';
  label.htmlFor = input.id;
  const save = el('button', 'btn-primary', 'Save');
  save.type = 'submit';
  const err = el('p', 'picker-error');
  err.id = 'picker-error';
  err.setAttribute('aria-live', 'polite');
  input.setAttribute('aria-describedby', err.id);
  const row = el('div', 'picker-row');
  row.append(input, save);
  form.append(label, row, err);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const res = ctx.profiles.add(input.value);
    if (res && res.error) {
      err.textContent = pickerError(res.error);
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    ctx.profiles.setActive(res.id);
    ctx.guest = null;
    goHome(ctx);
  });
  box.append(form);
  return { box, focus: model.people.length === 0 ? input : h };
}

function rebuild(old, ctx) {
  const { box, focus } = build(ctx);
  old.replaceWith(box);
  focus.focus();
}

/** Appends the picker to root. The add field gets focus when nobody exists yet. */
export function render(root, ctx) {
  const { box, focus } = build(ctx);
  root.append(box);
  if (focus.tagName === 'INPUT' || focus.tagName === 'BUTTON') focus.focus();
}

export function unmount() {}
