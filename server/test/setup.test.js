// Story 4: npm run setup, startup refusal without a secret, the seed
// (counts, idempotency, realistic data) and the reset script.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { seed } = require('../db/seed');
const { openDb } = require('../db/connection');
const { tempDbPath } = require('./helpers');
const { addDays, localDate } = require('../lib/dates');

const SERVER = path.join(__dirname, '..');

function run(script, env, timeoutMs = 8000) {
  return new Promise((resolve) => {
    const clean = { ...process.env };
    delete clean.JWT_SECRET;
    const child = spawn(process.execPath, [path.join(SERVER, script)], { env: { ...clean, LOG_LEVEL: 'silent', ...env } });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.on('close', (code) => { clearTimeout(timer); resolve({ code, stdout, stderr }); });
  });
}

const freePort = () => new Promise((resolve) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
});
const canConnect = (port) => new Promise((resolve) => {
  const sock = net.connect(port, '127.0.0.1');
  sock.once('connect', () => { sock.destroy(); resolve(true); });
  sock.once('error', () => resolve(false));
});
const secretIn = (file) => /^JWT_SECRET=(.*)$/m.exec(fs.readFileSync(file, 'utf8'))[1];

test('setup creates .env with a random 48-byte secret, keeps it on re-run, and differs per clone', async () => {
  const dir = path.dirname(tempDbPath());
  const envA = path.join(dir, 'a.env');
  const envB = path.join(dir, 'b.env');
  assert.equal((await run('scripts/setup.js', { DOTENV_PATH: envA })).code, 0);
  const first = secretIn(envA);
  assert.ok(first.length >= 32);
  assert.match(first, /^[A-Za-z0-9_-]{64}$/);
  await run('scripts/setup.js', { DOTENV_PATH: envA });
  assert.equal(secretIn(envA), first);
  await run('scripts/setup.js', { DOTENV_PATH: envB });
  assert.notEqual(secretIn(envB), first);
});

for (const [label, secret] of [['missing', undefined], ['empty', ''], ['shorter than 32 characters', 'x'.repeat(31)]]) {
  test(`the server refuses to start when JWT_SECRET is ${label}`, async () => {
    const port = await freePort();
    const env = { PORT: String(port), DB_PATH: tempDbPath(), DOTENV_PATH: path.join(path.dirname(tempDbPath()), 'none.env') };
    if (secret !== undefined) env.JWT_SECRET = secret;
    const r = await run('index.js', env);
    assert.equal(r.code, 1);
    assert.equal(r.stderr.trim(), 'JWT_SECRET is missing. Run `npm run setup` in the server folder.');
    assert.equal(await canConnect(port), false);
  });
}

test('with a valid secret the server starts, answers /health, logs missing Jira setting names only, and stops', async () => {
  const port = await freePort();
  const dbPath = tempDbPath();
  seed({ dbPath, log: () => {} });
  const clean = { ...process.env };
  delete clean.LOG_LEVEL;
  const child = spawn(process.execPath, [path.join(SERVER, 'index.js')], {
    env: { ...clean, PORT: String(port), DB_PATH: dbPath, JWT_SECRET: 'k'.repeat(48), DOTENV_PATH: path.join(path.dirname(dbPath), 'none.env') },
  });
  let output = '';
  child.stdout.on('data', (d) => { output += d; });
  child.stderr.on('data', (d) => { output += d; });
  try {
    let health = null;
    for (let i = 0; i < 40 && !health; i += 1) {
      await new Promise((r) => setTimeout(r, 150));
      health = await fetch(`http://127.0.0.1:${port}/health`).then((r) => r.json()).catch(() => null);
    }
    assert.equal(health.status, 'ok');
    assert.equal(health.escalation_configured, false);
    assert.match(output, /JIRA_BASE_URL/);
    assert.ok(!/error/i.test(output.replace(/startup\.\w+/g, '')), output);
    assert.ok(!output.includes('k'.repeat(48)));
  } finally {
    child.kill();
  }
});

test('the code contains no hard-coded JWT fallback', () => {
  for (const file of ['index.js', 'app.js', 'config.js', 'middleware/requireAuth.js', 'routes/auth.js']) {
    const text = fs.readFileSync(path.join(SERVER, file), 'utf8');
    assert.ok(!/sprint-zero-dev-secret/.test(text), file);
    assert.ok(!/JWT_SECRET\s*\|\|\s*['"]/.test(text), file);
  }
});

test('seed: counts, @example.org emails, realistic names, exactly the five persona logins', () => {
  const dbPath = tempDbPath();
  const summary = seed({ dbPath, log: () => {} });
  assert.deepEqual([summary.members, summary.users, summary.categories], [50, 5, 5]);
  assert.ok(summary.knowledge_articles >= 20);
  const db = openDb(dbPath);
  const cats = db.prepare('SELECT DISTINCT category_code FROM benefits').all();
  assert.equal(cats.length, 5);
  const members = db.prepare('SELECT first_name, last_name, email FROM members').all();
  for (const m of members) {
    assert.match(m.email, /@example\.org$/);
    assert.ok(!/test|user\s*\d|\d/i.test(`${m.first_name} ${m.last_name}`), `${m.first_name} ${m.last_name}`);
  }
  const logins = db.prepare('SELECT email FROM users ORDER BY email').all().map((u) => u.email);
  assert.deepEqual(logins, ['daniel.kim@example.org', 'james.oconnor@example.org', 'marcus.okafor@example.org', 'priya.raman@example.org', 'sofia.alvarez@example.org']);
  assert.ok(db.prepare("SELECT 1 FROM members WHERE email = 'helen.brooks@example.org' AND category_code = 'retired'").get());
  db.close();
});

test('seed scenarios: at least two members in every category, plan, status and renewal outcome', () => {
  const dbPath = tempDbPath();
  seed({ dbPath, log: () => {} });
  const db = openDb(dbPath);
  const { getProfile } = require('../services/memberService');
  const ids = db.prepare('SELECT id FROM members').all();
  const today = localDate(new Date());
  const tally = {};
  const bump = (k) => { tally[k] = (tally[k] || 0) + 1; };
  for (const { id } of ids) {
    const p = getProfile(db, id, today);
    bump(`category:${p.category.code}`);
    bump(`plan:${p.payment_plan.code}`);
    bump(`status:${p.status.code}`);
    bump(`outcome:${p.renewal.outcome}`);
    p.renewal.blocking_reasons.forEach((r) => bump(`reason:${r}`));
  }
  db.close();
  const needed = ['category:student', 'category:early_career', 'category:professional', 'category:fellow', 'category:retired',
    'plan:annual', 'plan:quarterly', 'plan:monthly', 'status:active', 'status:expiring_soon', 'status:grace_period', 'status:lapsed',
    'status:suspended', 'outcome:eligible', 'outcome:eligible_with_reinstatement_fee', 'outcome:not_yet_eligible', 'outcome:blocked',
    'outcome:must_rejoin', 'reason:outside_window', 'reason:outstanding_balance', 'reason:suspended', 'reason:student_verification_expired',
    'reason:lapsed_over_12_months'];
  for (const k of needed) assert.ok((tally[k] || 0) >= 2, `${k}: ${tally[k] || 0}`);
});

test('re-seeding keeps conversations, still has 50 members and 5 logins, and refreshes dates', () => {
  const dbPath = tempDbPath();
  seed({ dbPath, today: '2026-01-01', log: () => {} });
  let db = openDb(dbPath);
  const member = db.prepare("SELECT id FROM members WHERE member_number = 'M-10432'").get();
  db.prepare("INSERT INTO conversations (id, member_id, title, channel, created_at, updated_at) VALUES ('KeepMe123456', ?, 'Kept', 'web', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')").run(member.id);
  db.close();
  const today = localDate(new Date());
  const summary = seed({ dbPath, today, log: () => {} });
  assert.deepEqual([summary.members, summary.users, summary.conversations], [50, 5, 1]);
  db = openDb(dbPath);
  const p1 = db.prepare("SELECT id, expiration_date FROM members WHERE member_number = 'M-10432'").get();
  assert.equal(p1.id, member.id);
  assert.equal(p1.expiration_date, addDays(today, 75));
  db.close();
});

test('reset deletes the database files', async () => {
  const dbPath = tempDbPath();
  seed({ dbPath, log: () => {} });
  const r = await run('scripts/reset.js', { DB_PATH: dbPath, DOTENV_PATH: path.join(path.dirname(dbPath), 'none.env') });
  assert.equal(r.code, 0);
  assert.equal(fs.existsSync(dbPath), false);
});
