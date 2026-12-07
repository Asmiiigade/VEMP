const HttpError = require('./httpError');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const ROLES = ['organizer', 'attendee'];

const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;

function isValidDate(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value);
}

const isValidTime = (v) => typeof v === 'string' && TIME_RE.test(v);

function fail(errors) {
  if (errors.length) throw new HttpError(400, 'Validation failed', errors);
}

function validateRegistration(body = {}) {
  const errors = [];
  if (!isNonEmptyString(body.name)) errors.push('name is required');
  if (typeof body.email !== 'string' || !EMAIL_RE.test(body.email)) {
    errors.push('a valid email is required');
  }
  if (typeof body.password !== 'string' || body.password.length < 6) {
    errors.push('password must be at least 6 characters');
  }
  if (body.role !== undefined && !ROLES.includes(body.role)) {
    errors.push(`role must be one of: ${ROLES.join(', ')}`);
  }
  fail(errors);
  return {
    name: body.name.trim(),
    email: body.email.trim().toLowerCase(),
    password: body.password,
    role: body.role || 'attendee',
  };
}

function validateLogin(body = {}) {
  const errors = [];
  if (!isNonEmptyString(body.email)) errors.push('email is required');
  if (!isNonEmptyString(body.password)) errors.push('password is required');
  fail(errors);
  return { email: body.email.trim().toLowerCase(), password: body.password };
}

/**
 * Validates event input. With `partial` (updates) only provided fields are
 * checked; otherwise title, description, date and time are required.
 */
function validateEvent(body = {}, { partial = false } = {}) {
  const errors = [];
  const out = {};
  const has = (k) => body[k] !== undefined;

  for (const field of ['title', 'description']) {
    if (has(field)) {
      if (!isNonEmptyString(body[field])) errors.push(`${field} must be a non-empty string`);
      else out[field] = body[field].trim();
    } else if (!partial) {
      errors.push(`${field} is required`);
    }
  }

  if (has('date')) {
    if (!isValidDate(body.date)) errors.push('date must be a valid date in YYYY-MM-DD format');
    else out.date = body.date;
  } else if (!partial) {
    errors.push('date is required');
  }

  if (has('time')) {
    if (!isValidTime(body.time)) errors.push('time must be in HH:mm (24h) format');
    else out.time = body.time;
  } else if (!partial) {
    errors.push('time is required');
  }

  if (has('location')) {
    if (body.location !== null && typeof body.location !== 'string') {
      errors.push('location must be a string');
    } else {
      out.location = body.location;
    }
  }

  if (has('capacity')) {
    if (body.capacity !== null && (!Number.isInteger(body.capacity) || body.capacity < 1)) {
      errors.push('capacity must be a positive integer');
    } else {
      out.capacity = body.capacity;
    }
  }

  if (partial && Object.keys(out).length === 0 && errors.length === 0) {
    errors.push('no updatable fields provided');
  }

  fail(errors);
  return out;
}

module.exports = { validateRegistration, validateLogin, validateEvent, ROLES };
