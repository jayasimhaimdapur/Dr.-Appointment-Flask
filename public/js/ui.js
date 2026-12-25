// Panels, forms, search pickers, confirmations and messages.
import { html, fill, debounce } from './lib.js';

let toastTimer;
export function toast(message) {
  const box = document.getElementById('toast');
  if (box.matches(':popover-open')) box.hidePopover();
  box.showPopover(); // a popover sits above open panels
  box.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.hidePopover(), 5000);
}

// A sheet that slides in from the right. Built on <dialog>, so focus and Escape work natively.
export function openPanel({ title, body, onClose, keep }) {
  const dialog = document.createElement('dialog');
  dialog.className = keep ? 'panel keep' : 'panel'; // "keep" stays open when the page behind changes
  dialog.setAttribute('aria-labelledby', 'panel-title');
  fill(dialog, html`
    <div class="panel-head">
      <h2 id="panel-title">${title}</h2>
      <button class="btn btn-quiet" type="button" data-close>Close</button>
    </div>
    <div class="panel-body">${body}</div>`);
  document.body.append(dialog);
  dialog.addEventListener('click', (event) => { if (event.target.closest('[data-close]')) dialog.close(); });
  dialog.addEventListener('close', () => { dialog.remove(); if (onClose) onClose(); });
  dialog.showModal();
  return { dialog, body: dialog.querySelector('.panel-body'), close: () => dialog.close() };
}

export function confirmDelete({ title, detail, action, run }) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'confirm';
    dialog.setAttribute('aria-labelledby', 'confirm-title');
    fill(dialog, html`
      <h2 id="confirm-title">${title}</h2>
      <p>${detail}</p>
      <p class="form-error" role="alert" hidden></p>
      <div class="actions">
        <button class="btn btn-danger" type="button" data-yes>${action}</button>
        <button class="btn" type="button" data-no autofocus>Keep it</button>
      </div>`);
    document.body.append(dialog);
    let done = false;
    dialog.querySelector('[data-no]').addEventListener('click', () => dialog.close());
    dialog.querySelector('[data-yes]').addEventListener('click', async (event) => {
      event.target.disabled = true;
      try {
        await run();
        done = true;
        dialog.close();
      } catch (error) {
        const box = dialog.querySelector('.form-error');
        box.textContent = error.message;
        box.hidden = false;
        event.target.disabled = false;
      }
    });
    dialog.addEventListener('close', () => { dialog.remove(); resolve(done); });
    dialog.showModal();
  });
}

let fieldCount = 0;

// One labelled field. The error line is linked to the input for screen readers.
export function field({ name, label, type = 'text', options, value = '', hint, optional, attrs = {} }) {
  const id = `f${(fieldCount += 1)}-${name}`;
  const extra = Object.entries(attrs).map(([key, v]) => html` ${key}="${v}"`);
  const described = html`aria-describedby="${id}-error${hint ? ` ${id}-hint` : ''}"`;
  let control;
  if (type === 'select') {
    control = html`<select id="${id}" name="${name}" ${described}${extra}>
      <option value="">Choose…</option>${options.map((group) => (group.options
    ? html`<optgroup label="${group.label}">${group.options.map((o) => optionTag(o, value))}</optgroup>`
    : optionTag(group, value)))}</select>`;
  } else if (type === 'textarea') {
    control = html`<textarea id="${id}" name="${name}" ${described}${extra}>${value}</textarea>`;
  } else {
    control = html`<input id="${id}" name="${name}" type="${type}" value="${value}" ${described}${extra}>`;
  }
  return html`<div class="field" data-field="${name}">
    <label for="${id}">${label}${optional ? html` <span class="optional">optional</span>` : ''}</label>
    ${hint ? html`<p class="hint" id="${id}-hint">${hint}</p>` : ''}
    ${control}
    <p class="field-error" id="${id}-error"></p>
  </div>`;
}
const optionTag = (option, selected) => {
  const { value, label } = typeof option === 'object' ? option : { value: option, label: option };
  return html`<option value="${value}"${String(value) === String(selected ?? '') ? html` selected` : ''}>${label}</option>`;
};

export function showErrors(form, error) {
  form.querySelectorAll('.field').forEach((box) => {
    const message = (error && error.fields && error.fields[box.dataset.field]) || '';
    box.classList.toggle('has-error', Boolean(message));
    box.querySelector('.field-error').textContent = message;
    box.querySelectorAll('input:not([type=hidden]), select, textarea').forEach((input) => {
      if (message) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
    });
  });
  const summary = form.querySelector('.form-error');
  summary.textContent = error ? error.message : '';
  summary.hidden = !error;
  const first = form.querySelector('.has-error input:not([type=hidden]):not(:disabled), .has-error select, .has-error textarea');
  if (first) first.focus();
}

// Wires a form: sends it, shows field errors in place, and blocks double clicks.
export function onSubmit(form, send) {
  form.noValidate = true;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('[type=submit]');
    if (button.disabled) return;
    button.disabled = true;
    showErrors(form, null);
    try {
      await send(Object.fromEntries(new FormData(form)));
    } catch (error) {
      if (form.isConnected) showErrors(form, error); else toast(error.message);
    } finally {
      button.disabled = false;
    }
  });
}

// A plain record form in a panel, used for patients, doctors, departments, payments and prescriptions.
export function formPanel({ title, fields, submit, save, ready }) {
  const panel = openPanel({
    title,
    body: html`<form class="form">
      ${fields}
      <p class="form-error" role="alert" hidden></p>
      <div class="actions"><button class="btn btn-main" type="submit">${submit}</button></div>
    </form>`,
  });
  const form = panel.body.querySelector('form');
  onSubmit(form, async (values) => { await save(values); panel.close(); });
  if (ready) ready(form);
  const first = form.querySelector('input:not([type=hidden]), select, textarea');
  if (first) first.focus();
  return panel;
}

// Type-to-search picker, for choosing one record out of thousands.
export function pickerField({ name, label, placeholder }) {
  const id = `p${(fieldCount += 1)}-${name}`;
  return html`<div class="field picker" data-field="${name}">
    <label for="${id}">${label}</label>
    <input id="${id}" type="text" role="combobox" autocomplete="off" aria-expanded="false" aria-autocomplete="list"
      aria-controls="${id}-list" aria-describedby="${id}-error" placeholder="${placeholder}">
    <input type="hidden" name="${name}">
    <ul class="picker-list" id="${id}-list" role="listbox" aria-label="${label}" hidden></ul>
    <p class="field-error" id="${id}-error"></p>
  </div>`;
}

export function wirePicker(box, { search, describe, emptyText, onPick }) {
  const input = box.querySelector('[role=combobox]');
  const hidden = box.querySelector('[type=hidden]');
  const list = box.querySelector('[role=listbox]');
  let rows = [];
  let active = -1;
  let request = 0;

  const close = () => {
    list.hidden = true;
    active = -1;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  };
  const mark = (index) => {
    active = index;
    [...list.children].forEach((item, i) => item.setAttribute('aria-selected', String(i === index)));
    const item = list.children[index];
    if (item && item.id) {
      input.setAttribute('aria-activedescendant', item.id);
      item.scrollIntoView({ block: 'nearest' });
    }
  };
  const pick = (index) => {
    const row = rows[index];
    if (!row) return;
    const { id, title } = describe(row);
    hidden.value = id;
    input.value = title;
    close();
    if (onPick) onPick(row);
  };
  const load = async () => {
    const ticket = (request += 1);
    try {
      const found = await search(input.value.trim());
      if (ticket !== request || document.activeElement !== input) return;
      rows = found;
      fill(list, rows.length
        ? rows.map((row, i) => {
          const { title, detail } = describe(row);
          return html`<li role="option" id="${list.id}-${i}" data-index="${i}" aria-selected="false"><b>${title}</b><span>${detail}</span></li>`;
        })
        : html`<li class="picker-empty">${emptyText}</li>`);
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      active = -1;
    } catch (error) {
      toast(error.message);
    }
  };
  const loadSoon = debounce(load, 160);

  input.addEventListener('input', () => { hidden.value = ''; loadSoon(); });
  input.addEventListener('click', () => { if (!hidden.value && list.hidden) load(); });
  input.addEventListener('blur', () => { request += 1; close(); });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (list.hidden) { load(); return; }
      if (rows.length) mark((active + (event.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length);
    } else if (event.key === 'Enter' && !list.hidden) {
      event.preventDefault();
      pick(active === -1 ? 0 : active);
    } else if (event.key === 'Escape' && !list.hidden) {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  });
  list.addEventListener('mousedown', (event) => {
    event.preventDefault(); // keep focus in the input
    const item = event.target.closest('[data-index]');
    if (item) pick(Number(item.dataset.index));
  });
}

export const statusTag = (status) => html`<span class="tag tag-${status.toLowerCase()}">${status}</span>`;

export const pager = ({ page, pageSize, total }) => (total > pageSize ? html`
  <nav class="pager" aria-label="Pages">
    <button class="btn" type="button" data-page="${page - 1}"${page <= 1 ? html` disabled` : ''}>Previous</button>
    <span>${(page - 1) * pageSize + 1} to ${Math.min(page * pageSize, total)} of ${total.toLocaleString('en-IN')}</span>
    <button class="btn" type="button" data-page="${page + 1}"${page * pageSize >= total ? html` disabled` : ''}>Next</button>
  </nav>` : '');

// Table with a label on every cell, so rows can stack on a phone.
export function table({ caption, columns, rows, empty }) {
  if (!rows.length) return html`<p class="empty">${empty}</p>`;
  return html`<table class="records">
    <caption class="visually-hidden">${caption}</caption>
    <thead><tr>${columns.map((c) => html`<th scope="col" class="${c.align || ''}">${c.head || html`<span class="visually-hidden">Actions</span>`}</th>`)}</tr></thead>
    <tbody>${rows.map((row) => html`<tr>${columns.map((c) => html`<td class="${c.align || ''} ${c.head ? '' : 'row-actions'}" data-label="${c.head || ''}">${c.cell(row)}</td>`)}</tr>`)}</tbody>
  </table>`;
}

