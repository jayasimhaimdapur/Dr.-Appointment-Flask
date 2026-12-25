// Opens the right page for the address, and shows help when MySQL cannot be reached.
import { html, fill, api } from './lib.js';
import { toast } from './ui.js';
import { bookPanel } from './actions.js';
import home from './views/home.js';
import daySheet from './views/daysheet.js';
import patientView from './views/patient.js';
import * as lists from './views/lists.js';

const main = document.getElementById('main');
const foot = document.getElementById('foot');
const menu = document.getElementById('menu');
const SITE = 'Doctor Appointment Management System';
let current = {};
let visit = 0;

let ownMove = false; // true when the site changes the address itself, for example after a booking
const go = (path) => { ownMove = window.location.hash !== `#${path}`; window.location.hash = `#${path}`; };
const replace = (path) => window.history.replaceState(null, '', `#${path}`);

function connectionHelp({ title, steps, host, port, user, database }) {
  document.title = `Not connected, ${SITE}`;
  fill(main, html`<div class="help">
    <h1>The website is not connected to MySQL</h1>
    <p class="help-reason">${title}.</p>
    <ol>${steps.map((step) => html`<li>${step}</li>`)}</ol>
    <p>If you changed the connection details, restart the website with "npm start".</p>
    <dl class="facts facts-row">
      <div><dt>Host</dt><dd>${host}</dd></div><div><dt>Port</dt><dd>${port}</dd></div>
      <div><dt>Username</dt><dd>${user}</dd></div><div><dt>Database</dt><dd>${database}</dd></div>
    </dl>
    <button class="btn btn-main" type="button" id="retry">Try again</button></div>`);
  document.getElementById('retry').addEventListener('click', open);
}

async function checkConnection() {
  const health = await api('/health');
  foot.textContent = health.connected
    ? `Connected to MySQL ${health.version} at ${health.host}:${health.port}, database ${health.database}`
    : 'Not connected to MySQL';
  foot.classList.toggle('is-down', !health.connected);
  return health;
}

async function open() {
  const ticket = (visit += 1);
  const address = window.location.hash.slice(1) || '/';
  const [path, search = ''] = address.split('?');
  const query = Object.fromEntries(new URLSearchParams(search));
  const [section = '', id] = path.split('/').filter(Boolean);
  document.querySelectorAll('dialog[open]:not(.keep)').forEach((dialog) => dialog.close());
  closeMenu();

  document.querySelectorAll('[data-tab]').forEach((link) => {
    const active = link.dataset.tab === section;
    if (active) { link.setAttribute('aria-current', 'page'); document.getElementById('menu-current').textContent = link.textContent; } else link.removeAttribute('aria-current');
  });

  let view = { '': home, day: daySheet }[section] || lists[section];
  if (section === 'patients' && /^\d+$/.test(id || '')) view = patientView;
  const page = document.createElement('div');
  page.className = `page page-${section || 'home'}`;
  try {
    if (!view) throw new Error('There is no page at this address.');
    const opened = await view(page, { query, path, id, go, replace });
    if (ticket !== visit) return;
    current = opened;
    document.title = `${opened.title}, ${SITE}`;
    main.replaceChildren(page);
    window.scrollTo(0, 0);
    opened.shown?.();
    if (!foot.textContent || foot.classList.contains('is-down')) checkConnection().catch(() => {});
  } catch (error) {
    if (ticket !== visit) return;
    current = {};
    const health = await checkConnection().catch(() => null);
    if (ticket !== visit) return;
    if (health && !health.connected) { connectionHelp(health); return; }
    fill(main, html`<div class="help"><h1>This page could not be shown</h1><p class="help-reason">${error.message}</p>
      <p><a href="#/">Go to the first page</a></p></div>`);
  }
}

function closeMenu() {
  menu.setAttribute('aria-expanded', 'false');
}
menu.addEventListener('click', () => menu.setAttribute('aria-expanded', String(menu.getAttribute('aria-expanded') !== 'true')));
document.getElementById('skip').addEventListener('click', () => main.focus());
document.getElementById('book').addEventListener('click', () => {
  const done = current.afterBooking || current.refresh || open;
  const from = current.date && current.date >= new Date().toLocaleDateString('en-CA') ? { date: current.date } : {};
  bookPanel({ ...from, done }).catch((error) => toast(error.message));
});
window.addEventListener('unhandledrejection', (event) => {
  event.preventDefault();
  console.error(event.reason);
  toast(event.reason?.message || 'That did not work. Try again.');
});
window.addEventListener('hashchange', () => {
  // Back, Forward and links also close a booking slip. The site's own moves leave it open.
  if (!ownMove) document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close());
  ownMove = false;
  open();
});
open();
