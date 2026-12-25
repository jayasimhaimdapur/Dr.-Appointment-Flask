// Small helpers shared by every page: safe HTML, API calls, dates and money.

class SafeHtml {
  constructor(markup) { this.markup = markup; }
  toString() { return this.markup; }
}
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const toMarkup = (value) => {
  if (value === null || value === undefined || value === false) return '';
  if (value instanceof SafeHtml) return value.markup;
  if (Array.isArray(value)) return value.map(toMarkup).join('');
  return String(value).replace(/[&<>"']/g, (char) => ESCAPES[char]);
};

// html`<b>${name}</b>` escapes every value, so stored text can never run as code.
export const html = (strings, ...values) => new SafeHtml(
  strings.reduce((out, part, i) => out + part + (i < values.length ? toMarkup(values[i]) : ''), ''),
);
export const raw = (markup) => new SafeHtml(markup); // only for markup written in this project
export const fill = (element, markup) => { element.innerHTML = toMarkup(markup); return element; };

export class ApiError extends Error {
  constructor(message, status, body = {}) {
    super(message);
    this.status = status;
    this.fields = body.fields || null;
    this.connection = body.connection || null;
  }
}

export async function api(path, { method = 'GET', body } = {}) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('The website server is not responding. Check that "npm start" is still running.', 0);
  }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(data.error || 'That did not work. Try again.', response.status, data);
  return data;
}

export const queryString = (params) => {
  const entries = Object.entries(params).filter(([, value]) => value !== '' && value !== undefined && value !== null);
  return entries.length ? `?${new URLSearchParams(entries)}` : '';
};

// Dates travel as "2026-12-23" and times as "10:30:00", the way MySQL stores them.
const pad = (n) => String(n).padStart(2, '0');
export const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => isoDate(new Date());
const parseDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
export const shiftDate = (iso, days) => { const d = parseDate(iso); d.setDate(d.getDate() + days); return isoDate(d); };
export const isDate = (iso) => /^\d{4}-\d{2}-\d{2}$/.test(iso || '') && isoDate(parseDate(iso)) === iso;

const dayFormat = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const shortFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const weekdayFormat = new Intl.DateTimeFormat('en-IN', { weekday: 'short' });
export const longDate = (iso) => dayFormat.format(parseDate(iso));
export const shortDate = (iso) => shortFormat.format(parseDate(iso));
export const dayAndDate = (iso) => `${weekdayFormat.format(parseDate(iso))}, ${shortDate(iso)}`;

export const clock = (time) => {
  const [h, m] = time.split(':').map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'am' : 'pm'}`;
};

// ₹1,200 for whole rupees, ₹749.50 when there are paise.
const rupees = (digits) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: digits, maximumFractionDigits: digits });
const whole = rupees(0);
const withPaise = rupees(2);
export const money = (amount) => (Number.isInteger(amount) ? whole : withPaise).format(amount);
export const phoneText = (phone) => (/^\d{10}$/.test(phone) ? `${phone.slice(0, 5)} ${phone.slice(5)}` : phone);
export const plural = (n, one, many = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;

export function debounce(fn, wait = 200) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), wait); };
}
