// A tiny console logger: one line per event with time, level, event name and
// IDs. Never pass passwords, tokens, Authorization headers or message text.
// Set LOG_LEVEL=silent to mute (the automated tests do this).

const SECRET_KEY = /token|secret|password|authorization/i;

function clean(fields) {
  const out = {};
  for (const [key, value] of Object.entries(fields || {})) {
    out[key] = SECRET_KEY.test(key) ? '[removed]' : value;
  }
  return out;
}

function write(level, event, fields) {
  if (process.env.LOG_LEVEL === 'silent') return;
  const extra = Object.entries(clean(fields))
    .map(([k, v]) => `${k}=${typeof v === 'string' ? v : JSON.stringify(v)}`)
    .join(' ');
  const line = `${new Date().toISOString()} ${level.toUpperCase()} ${event}${extra ? ' ' + extra : ''}`;
  (level === 'error' ? console.error : console.log)(line);
}

module.exports = {
  info: (event, fields) => write('info', event, fields),
  warn: (event, fields) => write('warn', event, fields),
  error: (event, fields) => write('error', event, fields),
};
