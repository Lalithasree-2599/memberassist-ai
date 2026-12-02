// Failed-login counter, held in memory (resets when the server restarts).
// 5 failures for the same lower-cased email + network address within
// 15 minutes block that pair for 15 minutes, even with the right password.
// A successful login clears the count. Runs BEFORE the password check.

const { AppError } = require('../lib/errors');
const log = require('../lib/logger');

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;
const BLOCK_MS = 15 * 60 * 1000;

function createLoginRateLimit(now) {
  const pairs = new Map(); // key -> { failures: [timestamps], blockedUntil }

  return function loginRateLimit(req, res, next) {
    const key = `${req.loginEmail}|${req.ip}`;
    const t = now().getTime();
    const entry = pairs.get(key) || { failures: [], blockedUntil: 0 };

    if (entry.blockedUntil > t) {
      const retryAfter = Math.ceil((entry.blockedUntil - t) / 1000);
      res.set('Retry-After', String(retryAfter));
      log.warn('login.rate_limited', { retry_after_seconds: retryAfter });
      return next(new AppError(429, 'rate_limited', 'Too many login attempts. Please wait 15 minutes and try again.',
        { retry_after_seconds: retryAfter }));
    }

    req.loginAttempt = {
      failed() {
        const recent = entry.failures.filter((ts) => t - ts < WINDOW_MS);
        recent.push(t);
        entry.failures = recent;
        if (recent.length >= MAX_FAILURES) {
          entry.blockedUntil = t + BLOCK_MS;
          entry.failures = [];
        }
        pairs.set(key, entry);
      },
      succeeded() {
        pairs.delete(key);
      },
    };
    return next();
  };
}

module.exports = { createLoginRateLimit, MAX_FAILURES, WINDOW_MS, BLOCK_MS };
