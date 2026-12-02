// Story 15 operator reconciliation: scripts/resolve-escalation.js is run as a
// real child process against the temp database and the stand-in Jira.
// Exit codes: 0 success, 1 refused, 2 usage error.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const h = require('./helpers');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'resolve-escalation.js');
const MIN = 60 * 1000;
const OPERATOR = 'Dana Whitfield';
const NOTE = 'Checked Jira by marker search on 2026-12-03 as operator';
let jira;
let app;
let token;

function run(args, { input = '', jiraUrl = jira.url } = {}) {
  const env = { ...process.env, DB_PATH: app.dbPath, DOTENV_PATH: path.join(path.dirname(app.dbPath), 'no.env'), LOG_LEVEL: 'silent' };
  for (const k of Object.keys(h.jiraEnv(''))) delete env[k];
  if (jiraUrl) Object.assign(env, h.jiraEnv(jiraUrl));
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [SCRIPT, ...args], { env });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('close', (code) => resolve({ code, stdout, stderr }));
    child.stdin.end(input);
  });
}

const resolveArgs = (id, ...rest) => ['--conversation', id, ...rest, '--operator', OPERATOR, '--note', NOTE];

// A fresh uncertain escalation (the create timed out without making a ticket), aged by `ageMs`.
async function makeUncertain(ageMs = 80 * MIN) {
  await h.jiraControl(jira.url, 'reset');
  await h.jiraControl(jira.url, 'mode', { create: 'timeout' });
  const { convId, preview } = await h.conversationWithOffer(app.base, token, 'speak to a human');
  const res = await h.confirm(app.base, token, convId, preview.preview_version);
  assert.equal(res.body.escalation.state, 'uncertain');
  await h.jiraControl(jira.url, 'mode', { create: 'success' });
  h.ageAttempt(app.db, convId, ageMs);
  return convId;
}

// Stand-in project: MS-130 long before the window, MS-131..MS-158 inside it, nothing after.
async function standardKeys(extra = {}) {
  const now = Date.now();
  await h.jiraControl(jira.url, 'issues', { issues: [{ number: 130, summary: 'Older request', created: new Date(now - 3 * 24 * 60 * MIN).toISOString() }] });
  await h.jiraControl(jira.url, 'issues', { range: { from: 131, to: extra.to || 158, created: new Date(now - 60 * MIN).toISOString() } });
}

const lastEvent = (id) => h.events(app.db, id).at(-1);

test.before(async () => {
  jira = await h.startStandin();
  app = await h.startApp({ jiraUrl: jira.url, timeoutMs: 600 });
  token = await h.login(app.base, h.P.P1);
});
test.after(async () => { await app.close(); await jira.close(); });

test('usage errors exit 2 and change nothing', async () => {
  const id = await makeUncertain();
  const before = h.events(app.db, id).length;
  for (const args of [
    ['--conversation', id, '--ticket', 'MS-151', '--note', NOTE],
    ['--conversation', id, '--ticket', 'MS-151', '--operator', OPERATOR, '--note', 'too short'],
    ['--conversation', id, '--ticket', 'MS-151', '--confirm-not-created', '--operator', OPERATOR, '--note', NOTE],
    ['--conversation', id, '--operator', OPERATOR, '--note', NOTE],
    ['--conversation', id, '--ticket', 'not-a-key', '--operator', OPERATOR, '--note', NOTE],
    ['--ticket', 'MS-1', '--operator', OPERATOR, '--note', NOTE],
  ]) {
    const r = await run(args);
    assert.equal(r.code, 2, args.join(' '));
    assert.match(r.stderr, /Usage/);
  }
  assert.equal(h.events(app.db, id).length, before);
  assert.equal(h.escalationRow(app.db, id).state, 'uncertain');
});

test('--show prints the escalation and its history and changes nothing', async () => {
  const id = await makeUncertain();
  const before = h.escalationRow(app.db, id);
  const r = await run(['--conversation', id, '--show']);
  assert.equal(r.code, 0);
  assert.match(r.stdout, /"state": "uncertain"/);
  assert.match(r.stdout, /claimed/);
  assert.deepEqual(h.escalationRow(app.db, id), before);
});

test('conversation IDs that start with "-" are accepted (regression)', async () => {
  const memberId = app.db.prepare("SELECT id FROM members WHERE member_number = 'M-10432'").get().id;
  app.db.prepare("INSERT INTO conversations (id, member_id, title, channel, created_at, updated_at) VALUES ('-dashFirst01', ?, NULL, 'web', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z')").run(memberId);
  const r = await run(['--conversation', '-dashFirst01', '--show']);
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /has no escalation/);
  const refused = await run(resolveArgs('-dashFirst01', '--ticket', 'MS-1'));
  assert.equal(refused.code, 1, refused.stderr);
});

test('--ticket records a verified ticket with an audit entry and no create call', async () => {
  const id = await makeUncertain();
  await h.jiraControl(jira.url, 'issues', { issues: [{ number: 151, summary: `[MemberAssist] Priya Raman — Member requested a human [MA-${id}]` }] });
  const r = await run(resolveArgs(id, '--ticket', 'MS-151'));
  assert.equal(r.code, 0, r.stderr);
  const row = h.escalationRow(app.db, id);
  assert.deepEqual([row.state, row.jira_issue_key, row.resolved_by], ['created', 'MS-151', 'operator']);
  const ev = lastEvent(id);
  assert.equal(ev.event, 'operator_ticket_recorded');
  assert.deepEqual([ev.detail.operator, ev.detail.note, ev.detail.verified_key], [OPERATOR, NOTE, 'MS-151']);
  assert.equal((await h.counters(jira.url, id)).create_attempts, 1); // only the original timed-out attempt
  const api = await h.req(app.base, 'GET', `/conversations/${id}`, { token });
  assert.equal(api.body.escalation.jira_issue_key, 'MS-151');
  assert.ok(!api.text.includes(OPERATOR) && !api.text.includes(NOTE));
});

for (const [label, setup, jiraUrl] of [
  ['a missing issue', async () => {}, undefined],
  ['an issue without the marker', async () => h.jiraControl(jira.url, 'issues', { issues: [{ number: 999, summary: 'Someone else' }] }), undefined],
  ['Jira not configured', async () => {}, null],
]) {
  test(`--ticket refuses for ${label} and records the refusal`, async () => {
    const id = await makeUncertain();
    await setup();
    const r = await run(resolveArgs(id, '--ticket', 'MS-999'), { jiraUrl });
    assert.equal(r.code, 1);
    assert.match(r.stderr, /REFUSED \(ticket_not_verified\)/);
    assert.equal(h.escalationRow(app.db, id).state, 'uncertain');
    assert.equal(lastEvent(id).event, 'operator_refused');
    assert.equal(lastEvent(id).detail.reason, 'ticket_not_verified');
  });
}

test('--confirm-not-created after a complete scan and typed CONFIRM; the member can then confirm again', async () => {
  const id = await makeUncertain();
  await standardKeys();
  const r = await run(resolveArgs(id, '--confirm-not-created'), { input: 'CONFIRM\n' });
  assert.equal(r.code, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /MS-131\.\.MS-158 \(28 issues\)/);
  const row = h.escalationRow(app.db, id);
  assert.deepEqual([row.state, row.last_error_code, row.resolved_by], ['failed', 'operator_confirmed_not_created', 'operator']);
  const ev = lastEvent(id);
  assert.equal(ev.event, 'operator_confirmed_not_created');
  assert.equal(ev.detail.operator, OPERATOR);
  assert.equal(ev.detail.note, NOTE);
  const e = ev.detail.evidence;
  assert.deepEqual([e.method, e.project, e.range, e.issues_checked, e.probe_beyond_top, e.marker_search],
    ['issue_key_scan', 'MS', 'MS-131..MS-158', 28, 'MS-159..MS-178 all not found', 'no match']);
  assert.ok(e.window_start && e.window_end);

  const detail = await h.req(app.base, 'GET', `/conversations/${id}`, { token });
  assert.deepEqual(detail.body.escalation.failure, { code: 'operator_confirmed_not_created', retryable: true });
  assert.equal(detail.body.escalation.actions.can_confirm, true);
  assert.ok(!detail.text.includes(OPERATOR) && !detail.text.includes(NOTE));
  assert.equal((await h.counters(jira.url, id)).create_attempts, 1);
  const preview = (await h.req(app.base, 'GET', `/conversations/${id}/escalation/preview`, { token })).body;
  const again = await h.confirm(app.base, token, id, preview.preview_version);
  assert.equal(again.status, 201);
  assert.equal((await h.counters(jira.url, id)).create_attempts, 2);
  assert.equal(again.body.escalation.attempt_count, 2);
});

test('anything other than CONFIRM aborts', async () => {
  const id = await makeUncertain();
  await standardKeys();
  const r = await run(resolveArgs(id, '--confirm-not-created'), { input: 'yes\n' });
  assert.equal(r.code, 1);
  assert.equal(lastEvent(id).detail.reason, 'aborted');
  assert.equal(h.escalationRow(app.db, id).state, 'uncertain');
});

const refusals = [
  ['too_early', { age: 30 * MIN }, async () => standardKeys()],
  ['evidence_unavailable (search error)', {}, async () => { await standardKeys(); await h.jiraControl(jira.url, 'mode', { search: 'error' }); }],
  ['evidence_unavailable (not configured)', { jiraUrl: null }, async () => {}],
  ['incomplete_scan', {}, async () => { await standardKeys(); await h.jiraControl(jira.url, 'issues', { delete: ['MS-140'] }); }, /MS-140/],
  ['match_found', {}, async (id) => {
    await standardKeys();
    await h.jiraControl(jira.url, 'issues', { issues: [{ number: 150, summary: `[MemberAssist] Priya Raman — Member requested a human [MA-${id}]`, indexed: false, created: new Date(Date.now() - 60 * MIN).toISOString() }] });
  }, /--ticket MS-150/],
  ['issues_beyond_index', {}, async () => { await standardKeys(); await h.jiraControl(jira.url, 'issues', { issues: [{ number: 159, summary: 'Brand new', indexed: false }] }); }],
  ['range_too_large', {}, async () => standardKeys({ to: 700 })],
];

for (const [label, opts, setup, pattern] of refusals) {
  const reason = label.split(' ')[0];
  test(`--confirm-not-created refuses: ${label}`, async () => {
    const id = await makeUncertain(opts.age);
    await setup(id);
    const r = await run(resolveArgs(id, '--confirm-not-created'), { input: 'CONFIRM\n', jiraUrl: opts.jiraUrl === null ? null : jira.url });
    await h.jiraControl(jira.url, 'mode', { search: 'normal' });
    assert.equal(r.code, 1, r.stdout + r.stderr);
    assert.match(r.stderr, new RegExp(`REFUSED \\(${reason}\\)`));
    if (pattern) assert.match(r.stderr, pattern);
    assert.equal(h.escalationRow(app.db, id).state, 'uncertain');
    const ev = lastEvent(id);
    assert.equal(ev.event, 'operator_refused');
    assert.equal(ev.detail.reason, reason);
    assert.equal(ev.detail.operator, OPERATOR);
    assert.ok(ev.detail.evidence);
  });
}

test('escalations that are not uncertain are refused (created, failed, absent)', async () => {
  const { convId, preview } = await h.conversationWithOffer(app.base, token);
  await h.confirm(app.base, token, convId, preview.preview_version);
  for (const option of [['--ticket', 'MS-142'], ['--confirm-not-created']]) {
    const r = await run(resolveArgs(convId, ...option), { input: 'CONFIRM\n' });
    assert.equal(r.code, 1);
    assert.match(r.stderr, /not_uncertain/);
  }
  assert.equal(h.escalationRow(app.db, convId).state, 'created');
  assert.equal(lastEvent(convId).detail.reason, 'not_uncertain');
  const none = await h.newConversation(app.base, token);
  await h.send(app.base, token, none, 'Hello');
  assert.equal((await run(resolveArgs(none, '--confirm-not-created'))).code, 1);
  assert.equal((await run(resolveArgs('AAAAAAAAAAAA', '--ticket', 'MS-1'))).code, 1);
});
