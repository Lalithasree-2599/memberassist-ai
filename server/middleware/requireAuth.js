// Checks the login token and sets req.user. The current member comes ONLY
// from the token's `mid` claim; nothing in the request body or query is used.

const jwt = require('jsonwebtoken');
const { AppError } = require('../lib/errors');

const unauthenticated = () => new AppError(401, 'unauthenticated', 'Please log in.');
const sessionExpired = () => new AppError(401, 'session_expired', 'Your session has expired. Please log in again.');

function requireAuth(req, res, next) {
  const { config, now, db } = req.app.locals.ctx;
  const header = req.get('authorization') || '';
  const match = /^Bearer ([^\s]+)$/.exec(header);
  if (!match) return next(unauthenticated());

  let claims;
  try {
    claims = jwt.verify(match[1], config.jwtSecret, {
      algorithms: ['HS256'],
      clockTimestamp: Math.floor(now().getTime() / 1000),
    });
  } catch (err) {
    return next(err.name === 'TokenExpiredError' ? sessionExpired() : unauthenticated());
  }
  if (typeof claims.mid !== 'string' || typeof claims.sub !== 'string') return next(unauthenticated());

  // The account must still exist (e.g. after `npm run reset`).
  const user = db.prepare('SELECT id, member_id FROM users WHERE id = ? AND member_id = ?').get(claims.sub, claims.mid);
  if (!user) return next(unauthenticated());

  req.user = { id: claims.sub, memberId: claims.mid, exp: claims.exp };
  return next();
}

module.exports = requireAuth;
