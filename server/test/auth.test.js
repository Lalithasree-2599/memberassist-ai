// Story 1, 2, 4 (backend parts): login, token expiry, rate limit, the
// five-logins-only rule, conventions (CORS, 404s, invalid JSON, 413).

const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { startApp, req, login, P, PASSWORD } = require('./helpers');
const data = require('../db/seedData');

let app;
test.before(async () => { app = await startApp(); });
test.after(() => app.close());

test('health is public and says escalation is not configured without Jira settings', async () => {
  const res = await req(app.base, 'GET', '/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'ok');
  assert.equal(res.body.escalation_configured, false);
  assert.match(res.body.time, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
});

test('login returns the contract shape and an 8-hour HS256 token with sub and mid', async () => {
  const res = await req(app.base, 'POST', '/auth/login', { body: { email: '  Priya.Raman@Example.org ', password: PASSWORD } });
  assert.equal(res.status, 200);
  assert.equal(res.body.token_type, 'Bearer');
  assert.deepEqual(Object.keys(res.body.user).sort(), ['email', 'first_name', 'id', 'last_name', 'member_id', 'name']);
  assert.equal(res.body.user.name, 'Priya Raman');
  const claims = jwt.verify(res.body.access_token, app.env.JWT_SECRET, { algorithms: ['HS256'] });
  assert.equal(claims.exp - claims.iat, 8 * 3600);
  assert.equal(claims.sub, res.body.user.id);
  assert.equal(claims.mid, res.body.user.member_id);
  assert.match(res.body.user.id, /^[A-Za-z0-9_-]{12}$/);
  assert.equal(res.body.expires_at, new Date(claims.exp * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z'));
  assert.ok(!JSON.stringify(res.body).includes('password'));
});

test('each persona can log in; the 45 other members and unknown emails get the same 401', async () => {
  for (const email of Object.values(P)) assert.ok(await login(app.base, email));
  const others = app.db.prepare(`SELECT m.email FROM members m LEFT JOIN users u ON u.member_id = m.id WHERE u.id IS NULL`).all();
  assert.equal(others.length, 45);
  assert.ok(others.some((o) => o.email === 'helen.brooks@example.org'));
  for (const email of [...others.slice(0, 4).map((o) => o.email), 'helen.brooks@example.org', 'nobody@example.org']) {
    const res = await req(app.base, 'POST', '/auth/login', { body: { email, password: PASSWORD }, headers: { 'X-Forwarded-For': email } });
    assert.equal(res.status, 401);
    assert.deepEqual(res.body, { error: 'invalid_credentials', message: 'Email or password is incorrect.' });
  }
});

test('missing or invalid fields return 400 validation_failed', async () => {
  const res = await req(app.base, 'POST', '/auth/login', { body: { email: 'priya.raman@example.org' } });
  assert.equal(res.status, 400);
  assert.equal(res.body.error, 'validation_failed');
  assert.equal(res.body.message, 'Please enter your email and password.');
  assert.deepEqual(res.body.details, { fields: { password: 'required' } });
  const bad = await req(app.base, 'POST', '/auth/login', { body: { email: 'no-at-sign', password: 'x' } });
  assert.equal(bad.status, 400);
});

test('rate limit: 5 failures block the pair (even the right password), 400s do not count, and it resets', async () => {
  const email = P.P3;
  for (let i = 0; i < 3; i += 1) await req(app.base, 'POST', '/auth/login', { body: { email } }); // 400s
  for (let i = 0; i < 5; i += 1) {
    const res = await req(app.base, 'POST', '/auth/login', { body: { email, password: 'wrong-password' } });
    assert.equal(res.status, 401, `failure ${i + 1}`);
  }
  const blocked = await req(app.base, 'POST', '/auth/login', { body: { email, password: PASSWORD } });
  assert.equal(blocked.status, 429);
  assert.equal(blocked.body.error, 'rate_limited');
  assert.equal(blocked.body.message, 'Too many login attempts. Please wait 15 minutes and try again.');
  assert.equal(blocked.headers.get('retry-after'), String(blocked.body.details.retry_after_seconds));
  assert.ok(blocked.body.details.retry_after_seconds > 890 && blocked.body.details.retry_after_seconds <= 900);

  app.clock.advance(15 * 60 * 1000 + 1000);
  assert.ok(await login(app.base, email));
  // Count restarted from zero: 4 failures then success still works.
  for (let i = 0; i < 4; i += 1) await req(app.base, 'POST', '/auth/login', { body: { email, password: 'nope' } });
  assert.ok(await login(app.base, email));
});

test('a successful login clears earlier failures', async () => {
  const email = P.P2;
  for (let i = 0; i < 4; i += 1) await req(app.base, 'POST', '/auth/login', { body: { email, password: 'bad' } });
  assert.ok(await login(app.base, email));
  for (let i = 0; i < 4; i += 1) await req(app.base, 'POST', '/auth/login', { body: { email, password: 'bad' } });
  assert.ok(await login(app.base, email));
});

test('GET /auth/me restores the session; missing, malformed, forged and expired tokens are refused', async () => {
  const token = await login(app.base, P.P1);
  const me = await req(app.base, 'GET', '/auth/me', { token });
  assert.equal(me.status, 200);
  assert.equal(me.body.user.email, P.P1);
  assert.ok(me.body.expires_at);

  const none = await req(app.base, 'GET', '/auth/me');
  assert.deepEqual(none.body, { error: 'unauthenticated', message: 'Please log in.' });
  assert.equal((await req(app.base, 'GET', '/auth/me', { token: 'not.a.jwt' })).body.error, 'unauthenticated');
  const claims = jwt.decode(token);
  const forged = jwt.sign({ sub: claims.sub, mid: claims.mid }, 'some-other-secret-that-is-long-enough-123', { expiresIn: '1h' });
  assert.equal((await req(app.base, 'GET', '/auth/me', { token: forged })).body.error, 'unauthenticated');

  const expired = jwt.sign({ sub: claims.sub, mid: claims.mid, iat: claims.iat - 9 * 3600, exp: claims.iat - 3600 }, app.env.JWT_SECRET);
  const exp = await req(app.base, 'GET', '/auth/me', { token: expired });
  assert.equal(exp.status, 401);
  assert.deepEqual(exp.body, { error: 'session_expired', message: 'Your session has expired. Please log in again.' });

  // The same login token expires 8 hours later.
  app.clock.advance(8 * 3600 * 1000 + 1000);
  assert.equal((await req(app.base, 'GET', '/me/membership', { token })).body.error, 'session_expired');
  app.clock.advance(-(8 * 3600 * 1000 + 1000));
});

test('passwords are stored only as bcrypt hashes', () => {
  const rows = app.db.prepare('SELECT password_hash FROM users').all();
  assert.equal(rows.length, 5);
  for (const r of rows) {
    assert.match(r.password_hash, /^\$2[aby]\$10\$/);
    assert.notEqual(r.password_hash, data.DEMO_PASSWORD);
  }
});

test('unknown routes, /auth/signup and logout return 404 not_found', async () => {
  for (const [method, path] of [['POST', '/auth/signup'], ['POST', '/auth/logout'], ['GET', '/nope'], ['DELETE', '/conversations']]) {
    const res = await req(app.base, method, path);
    assert.equal(res.status, 404, `${method} ${path}`);
    assert.deepEqual(res.body, { error: 'not_found', message: 'Not found.' });
  }
});

test('invalid JSON returns 400 invalid_json; bodies over 16 KB return 413', async () => {
  const bad = await req(app.base, 'POST', '/auth/login', { raw: '{"email":' });
  assert.equal(bad.status, 400);
  assert.deepEqual(bad.body, { error: 'invalid_json', message: "The request couldn't be read." });
  const big = await req(app.base, 'POST', '/auth/login', { body: { email: P.P1, password: 'x'.repeat(17 * 1024) } });
  assert.equal(big.status, 413);
  assert.deepEqual(big.body, { error: 'payload_too_large', message: 'That message is too long.' });
});

test('CORS allows the client origin, GET/POST, and exposes Retry-After', async () => {
  const res = await fetch(`${app.base}/auth/login`, {
    method: 'OPTIONS',
    headers: { Origin: 'http://localhost:5173', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization,content-type' },
  });
  assert.equal(res.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  assert.match(res.headers.get('access-control-allow-methods'), /GET,POST/);
  assert.match(res.headers.get('access-control-allow-headers'), /Authorization,Content-Type/);
  const get = await fetch(`${app.base}/health`, { headers: { Origin: 'http://localhost:5173' } });
  assert.equal(get.headers.get('access-control-expose-headers'), 'Retry-After');
});
