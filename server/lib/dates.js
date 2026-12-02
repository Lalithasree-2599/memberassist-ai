// Small date helpers. Calendar dates are "YYYY-MM-DD" strings; timestamps are
// ISO 8601 UTC without milliseconds ("2026-12-01T21:14:05Z").

const DAY_MS = 24 * 60 * 60 * 1000;

function pad(n) {
  return String(n).padStart(2, '0');
}

// "Today" in the server's local time zone.
function localDate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function isoTimestamp(date) {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function toUtcMs(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function fromUtcMs(ms) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

function addDays(ymd, days) {
  return fromUtcMs(toUtcMs(ymd) + days * DAY_MS);
}

// Whole days from `from` to `to` (positive when `to` is later).
function daysBetween(from, to) {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS);
}

// Add calendar months, clamping the day (Jan 31 + 1 month = Feb 28/29).
function addMonths(ymd, months) {
  const [y, m, d] = ymd.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return fromUtcMs(target.getTime());
}

module.exports = { DAY_MS, localDate, isoTimestamp, addDays, daysBetween, addMonths };
