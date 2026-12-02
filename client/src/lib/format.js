const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

// "2027-02-14" -> "February 14, 2027". Calendar dates are not shifted by time zone.
export function formatDate(yyyyMmDd) {
  if (!yyyyMmDd) return '';
  const [y, m, d] = String(yyyyMmDd).slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return '';
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

// ISO timestamp -> "December 1, 2026" in the member's local time.
export function formatTimestamp(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

// 2581 -> "$25.81", 123456 -> "$1,234.56".
export function formatMoney(cents) {
  const value = (Number(cents) || 0) / 100;
  return value.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}
