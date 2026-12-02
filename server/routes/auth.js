// POST /auth/login and GET /auth/me. There is no sign-up and no logout
// endpoint (logout is client-side).

const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const requireAuth = require('../middleware/requireAuth');
const { createLoginRateLimit } = require('../middleware/loginRateLimit');
const { jsonBody } = require('../middleware/errorHandler');
const { AppError, validationFailed } = require('../lib/errors');
const { isoTimestamp } = require('../lib/dates');
const log = require('../lib/logger');

const TOKEN_LIFETIME_SECONDS = 8 * 60 * 60;
// Compared against when the email is unknown, so timing doesn't reveal which accounts exist.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

function userObject(row) {
  return {
    id: row.user_id,
    member_id: row.member_id,
    first_name: row.first_name,
    last_name: row.last_name,
    name: `${row.first_name} ${row.last_name}`,
    email: row.email,
  };
}

function findUser(db, where, value) {
  return db.prepare(`SELECT u.id AS user_id, u.member_id, u.email, u.password_hash, m.first_name, m.last_name
    FROM users u JOIN members m ON m.id = u.member_id WHERE ${where} = ?`).get(value);
}

// Validation runs first: a 400 never counts toward the rate limit.
function validateLogin(req, res, next) {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const fields = {};
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : null;
  if (!email) fields.email = 'required';
  else if (email.length < 3 || email.length > 254 || !email.includes('@')) fields.email = 'format';
  if (typeof body.password !== 'string' || body.password.length === 0) fields.password = 'required';
  else if (body.password.length > 200) fields.password = 'length';
  if (Object.keys(fields).length) return next(validationFailed('Please enter your email and password.', fields));
  req.loginEmail = email;
  req.loginPassword = body.password;
  return next();
}

function createAuthRouter(ctx) {
  const router = express.Router();
  const rateLimit = createLoginRateLimit(ctx.now);

  router.post('/login', jsonBody, validateLogin, rateLimit, (req, res, next) => {
    const user = findUser(ctx.db, 'u.email', req.loginEmail);
    const ok = bcrypt.compareSync(req.loginPassword, user ? user.password_hash : DUMMY_HASH) && !!user;
    if (!ok) {
      req.loginAttempt.failed();
      log.info('login.failed');
      return next(new AppError(401, 'invalid_credentials', 'Email or password is incorrect.'));
    }
    req.loginAttempt.succeeded();
    const iat = Math.floor(ctx.now().getTime() / 1000);
    const exp = iat + TOKEN_LIFETIME_SECONDS;
    const accessToken = jwt.sign({ sub: user.user_id, mid: user.member_id, iat, exp }, ctx.config.jwtSecret, { algorithm: 'HS256' });
    log.info('login.success', { user_id: user.user_id });
    return res.json({
      access_token: accessToken,
      token_type: 'Bearer',
      expires_at: isoTimestamp(new Date(exp * 1000)),
      user: userObject(user),
    });
  });

  router.get('/me', requireAuth, (req, res) => {
    const user = findUser(ctx.db, 'u.id', req.user.id);
    res.json({ user: userObject(user), expires_at: isoTimestamp(new Date(req.user.exp * 1000)) });
  });

  return router;
}

module.exports = { createAuthRouter };
