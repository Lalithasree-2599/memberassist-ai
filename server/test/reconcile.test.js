// Reconcile ("Check again") rules 1-7, and the rules that must never break:
// a search can only adopt; empty, failed or too-early searches change nothing.

const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

const MIN = 60 * 1000;
let jira;
let app;
let token;
const mode = (m) => h.jiraControl(jira.url, 'mode', { create: 'success', create_delay_ms: 0, search: 'normal', ...m });
const searches = async () => (await (await fetch(`${jira.url}/__control/state`)).json()).calls.search;
const reconcile = (convId, base = app.base, t = token) => h.req(base, 'POST', `/conversations/${convId}/escalation/reconcile`, { token: t });

// An escalation left uncertain by a create timeout. `created` decides whether the stand-in made the ticket.
async function uncertain(created) {
  await mode({ create: created ? 'create_then_timeout' : 'timeout' });
  const { convId, preview } = await h.conversationWithOffer(app.base, token, 'speak to a human');
  const res = await h.confirm(app.base, token, convId, preview.preview_version);
  assert.equal(res.body.escalation.state, 'uncertain');
  await mode({});
  return convId;
}

test.before(async () => {
  jira = await h.startStandin();
  app = await h.startApp({ jiraUrl: jira.url, timeoutMs: 1000 });
  token = await h.login(app.base, h.P.P1);
});
test.after(async () => { await app.close(); await jira.close(); });

test('not applicable without an escalation, or when created or failed', async () => {
  const before = await searches();
  const id = await h.newConversation(app.base, token);
  await h.send(app.base, token, id, 'Hello');
  assert.deepEqual((await reconcile(id)).body, { escalation: null, reconciliation: { outcome: 'not_applicable', searched: false } });
  const { convId, preview } = await h.conversationWithOffer(app.base, token);
  await h.confirm(app.base, token, convId, preview.preview_version);
  assert.equal((await reconcile(convId)).body.reconciliation.outcome, 'not_applicable');
  assert.equal(await searches(), before);
});

test('within 2 minutes: waiting_for_index, no search, nothing changes', async () => {
  const id = await uncertain(true);
  const before = await searches();
  const row = h.escalationRow(app.db, id);
  const res = await reconcile(id);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.reconciliation, { outcome: 'waiting_for_index', searched: false });
  assert.equal(await searches(), before);
  assert.deepEqual(h.escalationRow(app.db, id), row);
  assert.equal(res.body.escalation.uncertain.next_check_after, new Date(Date.parse(row.attempt_started_at) + 2 * MIN).toISOString().replace(/\.\d{3}Z$/, 'Z'));
});

test('after 2 minutes a ticket with the exact marker is adopted, with no extra create', async () => {
  const id = await uncertain(true);
  h.ageAttempt(app.db, id, 3 * MIN);
  const res = await reconcile(id);
  assert.deepEqual(res.body.reconciliation, { outcome: 'adopted', searched: true });
  assert.equal(res.body.escalation.state, 'created');
  assert.equal(res.body.escalation.resolved_by, 'system');
  assert.match(res.body.escalation.jira_issue_key, /^MS-\d+$/);
  assert.ok(h.events(app.db, id).some((e) => e.event === 'search_found'));
  assert.deepEqual(await h.counters(jira.url, id), { marker: `MA-${id}`, create_attempts: 1, tickets_created: 1 });
});

test('an empty search leaves it uncertain, then throttles, and never enables a create', async () => {
  const id = await uncertain(false);
  // A fuzzy text match without the exact [MA-...] marker must be ignored.
  await h.jiraControl(jira.url, 'issues', { issues: [{ summary: `Question about "MA-${id}" from a member` }] });
  h.ageAttempt(app.db, id, 3 * MIN);
  const res = await reconcile(id);
  assert.deepEqual(res.body.reconciliation, { outcome: 'not_found_yet', searched: true });
  const e = res.body.escalation;
  assert.equal(e.state, 'uncertain');
  assert.ok(e.last_reconciled_at);
  assert.deepEqual(e.actions, { can_confirm: false, can_check_again: true });
  assert.equal(h.events(app.db, id).at(-1).event, 'search_empty');
  const before = await searches();
  assert.equal((await reconcile(id)).body.reconciliation.outcome, 'throttled');
  assert.equal(await searches(), before);
  const conf = await h.confirm(app.base, token, id, `sha256:${'c'.repeat(64)}`);
  assert.equal(conf.status, 202);
  assert.equal(conf.body.escalation.state, 'uncertain');
  assert.deepEqual(await h.counters(jira.url, id), { marker: `MA-${id}`, create_attempts: 1, tickets_created: 0 });
});

for (const search of ['error', 'timeout', 'unreadable']) {
  test(`a search ${search} is search_failed and changes only the audit trail`, async () => {
    const id = await uncertain(true);
    h.ageAttempt(app.db, id, 3 * MIN);
    await mode({ search });
    const res = await reconcile(id);
    await mode({});
    assert.deepEqual(res.body.reconciliation, { outcome: 'search_failed', searched: true });
    assert.equal(res.body.escalation.state, 'uncertain');
    assert.equal(h.events(app.db, id).at(-1).event, 'search_error');
    assert.equal((await h.counters(jira.url, id)).create_attempts, 1);
  });
}

test('several exact matches: the earliest is adopted and every key is recorded', async () => {
  const id = await uncertain(false);
  const t = Date.now();
  await h.jiraControl(jira.url, 'issues', { issues: [
    { summary: `[MemberAssist] Priya Raman — Member requested a human [MA-${id}]`, created: new Date(t - 5000).toISOString() },
    { summary: `[MemberAssist] Priya Raman — Member requested a human [MA-${id}]`, created: new Date(t - 9000).toISOString() },
  ] });
  const state = await (await fetch(`${jira.url}/__control/state`)).json();
  const mine = state.issues.filter((i) => i.summary.includes(`[MA-${id}]`)).sort((a, b) => Date.parse(a.created.replace('+0000', 'Z')) - Date.parse(b.created.replace('+0000', 'Z')));
  h.ageAttempt(app.db, id, 3 * MIN);
  const res = await reconcile(id);
  assert.equal(res.body.escalation.jira_issue_key, mine[0].key);
  const found = h.events(app.db, id).find((e) => e.event === 'search_found');
  assert.deepEqual(found.detail.keys.sort(), mine.map((i) => i.key).sort());
});

test('a stale in_progress row: status stays a pure read; reconcile moves it to uncertain, then searches', async () => {
  const id = await uncertain(true);
  app.db.prepare("UPDATE escalations SET state = 'in_progress' WHERE conversation_id = ?").run(id);
  h.ageAttempt(app.db, id, 3 * MIN);
  const before = h.escalationRow(app.db, id);
  const status = await h.req(app.base, 'GET', `/conversations/${id}/escalation`, { token });
  assert.equal(status.body.escalation.state, 'in_progress');
  assert.deepEqual(h.escalationRow(app.db, id), before);
  const res = await reconcile(id);
  assert.equal(res.body.reconciliation.outcome, 'adopted');
  assert.deepEqual(h.events(app.db, id).slice(-2).map((e) => e.event), ['uncertain', 'search_found']);
});

test('a fresh in_progress row is reported as in_progress with no search', async () => {
  const id = await uncertain(false);
  app.db.prepare("UPDATE escalations SET state = 'in_progress' WHERE conversation_id = ?").run(id);
  const before = await searches();
  assert.equal((await reconcile(id)).body.reconciliation.outcome, 'in_progress');
  assert.equal(await searches(), before);
});

test('after 24 hours contact_office is true, and a late-appearing ticket is still adopted', async () => {
  const id = await uncertain(false);
  h.ageAttempt(app.db, id, 25 * 60 * MIN);
  const res = await reconcile(id);
  assert.equal(res.body.escalation.uncertain.contact_office, true);
  assert.equal(res.body.escalation.conversation_marker, `MA-${id}`);
  await h.jiraControl(jira.url, 'issues', { issues: [{ summary: `[MemberAssist] Priya Raman — Member requested a human [MA-${id}]`, created: new Date(Date.now() - 24 * 60 * MIN).toISOString() }] });
  h.ageAttempt(app.db, id, MIN); // past the 30-second throttle
  assert.equal((await reconcile(id)).body.reconciliation.outcome, 'adopted');
});

test('without Jira configuration: search_unavailable and nothing changes', async () => {
  const id = await uncertain(false);
  h.ageAttempt(app.db, id, 3 * MIN);
  const bare = await h.startApp({ dbPath: app.dbPath });
  try {
    const t = await h.login(bare.base, h.P.P1);
    const before = h.escalationRow(app.db, id);
    assert.deepEqual((await reconcile(id, bare.base, t)).body.reconciliation, { outcome: 'search_unavailable', searched: false });
    assert.deepEqual(h.escalationRow(app.db, id), before);
  } finally { await bare.close(); }
});
