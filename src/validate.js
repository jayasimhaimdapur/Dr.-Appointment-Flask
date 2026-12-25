const { HttpError } = require('./errors');

// Each rule takes the raw value and returns the cleaned one, or throws a message for the user.
const clean = (value) => (value === undefined || value === null ? '' : String(value).trim());
const fail = (message) => { throw new HttpError(422, message); };

const text = (label, { max = 255, optional = false } = {}) => (raw) => {
  const value = clean(raw);
  if (!value) return optional ? null : fail(`Enter the ${label}.`);
  if (value.length > max) fail(`Keep this under ${max} characters.`);
  return value;
};

const phone = () => (raw) => {
  const value = clean(raw).replace(/[\s()-]/g, '');
  if (!value) fail('Enter a phone number.');
  if (!/^\+?\d{7,15}$/.test(value)) fail('Use 7 to 15 digits, with an optional + in front.');
  return value;
};

const email = ({ optional = false } = {}) => (raw) => {
  const value = clean(raw);
  if (!value) return optional ? null : fail('Enter an email address.');
  if (value.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) fail('This does not look like an email address.');
  return value;
};

const integer = (label, min, max) => (raw) => {
  const value = clean(raw);
  if (!value) fail(`Enter the ${label}.`);
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) fail(`Use a whole number from ${min} to ${max}.`);
  return number;
};

const amount = () => (raw) => {
  const value = clean(raw);
  if (!value) fail('Enter the amount.');
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(value) || Number(value) <= 0) fail('Use an amount above zero, such as 500 or 499.50.');
  return Number(value);
};

const oneOf = (label, options) => (raw) => {
  const value = clean(raw);
  return options.includes(value) ? value : fail(`Choose the ${label}.`);
};

const reference = (label) => (raw) => {
  const number = Number(clean(raw));
  return Number.isInteger(number) && number > 0 ? number : fail(`Choose the ${label}.`);
};

const isDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

const date = () => (raw) => {
  const value = clean(raw);
  return isDate(value) ? value : fail('Choose a date.');
};

const time = () => (raw) => {
  const value = clean(raw);
  return /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value) ? value : fail('Choose a time.');
};

// Checks a whole form and reports every problem at once, field by field.
function validate(body, rules) {
  const values = {};
  const problems = {};
  for (const [field, rule] of Object.entries(rules)) {
    try {
      values[field] = rule((body || {})[field]);
    } catch (error) {
      problems[field] = error.message;
    }
  }
  if (Object.keys(problems).length) {
    throw new HttpError(422, 'Check the highlighted fields.', problems);
  }
  return values;
}

function idParam(req) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw new HttpError(404, 'That record does not exist.');
  return id;
}

const PAGE_SIZE = 25;
function paging(req) {
  const page = Math.min(Math.max(parseInt(req.query.page, 10) || 1, 1), 100000);
  return { page, pageSize: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE };
}

// "%rao%" for LIKE, with the user's own % and _ treated as plain characters.
const like = (value) => `%${String(value || '').trim().replace(/[\\%_]/g, '\\$&')}%`;

module.exports = {
  text, phone, email, integer, amount, oneOf, reference, date, time,
  isDate, validate, idParam, paging, like,
};
