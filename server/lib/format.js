// Display formatting shared by replies and the escalation preview.

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

// 2581 -> "$25.81", 123456 -> "$1,234.56"
function formatCents(cents) {
  const dollars = Math.floor(Math.abs(cents) / 100).toLocaleString('en-US');
  const rest = String(Math.abs(cents) % 100).padStart(2, '0');
  return `${cents < 0 ? '-' : ''}$${dollars}.${rest}`;
}

// "2026-12-31" -> "December 31, 2026"
function formatDate(ymd) {
  if (!ymd) return '';
  const [y, m, d] = ymd.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

// "2026-12-01T20:02:11Z" -> "2026-12-01 20:02 UTC"
function formatTicketTime(iso) {
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}

module.exports = { formatCents, formatDate, formatTicketTime };
