// Stories 14, 15 (duplicates, uncertain outcomes), 16 and 18 against the
// stand-in Jira. Every escalation's attempt_count must equal the stand-in's
// create_attempts counter for its marker.

const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

let jira;
let app;
let tokens = {};
const mode = (m) => h.jiraControl(jira.url, 'mode', { create: 'success', create_delay_ms: 0, search: 'normal', ...m });

test.before(async () => {
  jira = await h.startStandin();
  app = await h.startApp({ jiraUrl: jira.url, timeoutMs: 2500 });
  for (const k of Object.keys(h.P)) tokens[k] = await h.login(app.base, h.P[k]);
});
test.beforeEach(() => mode({}));
test.after(async () => { await app.close(); await jira.close(); });

test('preview shows everything that will be sent, and changes nothing', async () => {
  const id = await h.newConversation(app.base, tokens.P5);
  await h.send(app.base, tokens.P5, id, 'Can I renew at the student rate?');
  const before = app.db.prepare('SELECT escalation_offer_state FROM messages WHERE conversation_id = ?').all(id);
  const res = await h.req(app.base, 'GET', `/conversations/${id}/escalation/preview`, { token: tokens.P5 });
  assert.equal(res.status, 200);
  const p = res.body;
  assert.match(p.preview_version, /^sha256:[0-9a-f]{64}$/);
  assert.equal(p.conversation_marker, `MA-${id}`);
  assert.deepEqual(Object.keys(p.member).sort(), ['balance_due', 'category', 'email', 'expiration_date', 'member_number', 'name', 'payment_plan', 'status']);
  assert.deepEqual([p.member.name, p.member.member_number, p.member.email, p.member.category, p.member.status, p.member.payment_plan, p.member.balance_due],
    ['Marcus Okafor', 'M-20871', h.P.P5, 'Student', 'Expiring soon', 'Annual', '$0.00']);
  assert.equal(p.question, 'Can I renew at the student rate?');
  assert.equal(p.reason.label, 'Student verification expired');
  assert.equal(p.messages.length, 2);
  assert.equal(p.disclosure, "This information will be shared with the association's support team in Jira.");
  assert.equal(p.ticket_summary, `[MemberAssist] Marcus Okafor — Student verification expired [MA-${id}]`);
  for (const v of Object.values(p.member)) assert.ok(p.ticket_description.includes(v));
  assert.ok(p.ticket_description.endsWith(`Reference: MA-${id}`));
  assert.deepEqual(app.db.prepare('SELECT escalation_offer_state FROM messages WHERE conversation_id = ?').all(id), before);
  assert.equal(h.escalationRow(app.db, id), undefined);
  // Same input, same version.
  assert.equal((await h.req(app.base, 'GET', `/conversations/${id}/escalation/preview`, { token: tokens.P5 })).body.preview_version, p.preview_version);
});

test('preview and confirm refuse when nothing was offered', async () => {
  const id = await h.newConversation(app.base, tokens.P1);
  await h.send(app.base, tokens.P1, id, 'Hello');
  const prev = await h.req(app.base, 'GET', `/conversations/${id}/escalation/preview`, { token: tokens.P1 });
  assert.deepEqual(prev.body, { error: 'escalation_not_offered', message: "There's nothing to escalate right now." });
  const conf = await h.confirm(app.base, tokens.P1, id, `sha256:${'0'.repeat(64)}`);
  assert.equal(conf.status, 409);
  assert.equal(conf.body.error, 'escalation_not_offered');
  const bad = await h.confirm(app.base, tokens.P1, id, 'sha256:xyz');
  assert.equal(bad.status, 400);
  assert.deepEqual(bad.body.details, { fields: { preview_version: 'format' } });
});

test('confirm creates exactly one ticket whose text equals the preview; replays return it', async () => {
  const { convId, preview } = await h.conversationWithOffer(app.base, tokens.P1, 'I want to talk to a person');
  const res = await h.confirm(app.base, tokens.P1, convId, preview.preview_version);
  assert.equal(res.status, 201);
  assert.equal(res.body.replayed, false);
  const e = res.body.escalation;
  assert.equal(e.state, 'created');
  assert.match(e.jira_issue_key, /^MS-\d+$/);
  assert.equal(e.resolved_by, 'system');
  assert.equal(e.attempt_count, 1);
  assert.deepEqual(e.actions, { can_confirm: false, can_check_again: false });
  assert.deepEqual(await h.counters(jira.url, convId), { marker: `MA-${convId}`, create_attempts: 1, tickets_created: 1 });
  const sent = (await (await fetch(`${jira.url}/__control/requests`)).json()).requests.at(-1);
  assert.equal(sent.summary, preview.ticket_summary);
  assert.equal(sent.description, preview.ticket_description);
  assert.deepEqual([sent.serviceDeskId, sent.requestTypeId], ['3', '17']);

  const replay = await h.confirm(app.base, tokens.P1, convId, preview.preview_version);
  assert.equal(replay.status, 200);
  assert.equal(replay.body.replayed, true);
  assert.equal(replay.body.escalation.jira_issue_key, e.jira_issue_key);
  const prev = await h.req(app.base, 'GET', `/conversations/${convId}/escalation/preview`, { token: tokens.P1 });
  assert.equal(prev.body.error, 'escalation_exists');
  const later = (await h.send(app.base, tokens.P1, convId, 'speak to a human')).body.assistant_message;
  assert.equal(later.body, `This conversation is already with the support team (ticket ${e.jira_issue_key}).`);
  assert.equal(later.intent, 'already_escalated');
  assert.equal(later.escalation_offer, null);
  const detail = (await h.req(app.base, 'GET', `/conversations/${convId}`, { token: tokens.P1 })).body;
  assert.equal(detail.escalation.jira_issue_key, e.jira_issue_key);
  assert.equal(detail.messages[1].escalation_offer.state, 'accepted');
  const list = (await h.req(app.base, 'GET', '/conversations', { token: tokens.P1 })).body.conversations;
  assert.deepEqual(list.find((c) => c.id === convId).escalation, { state: 'created', jira_issue_key: e.jira_issue_key });
  assert.equal((await h.counters(jira.url, convId)).create_attempts, 1);
});

test('preview_outdated: a new message, a membership change and a worked-out status change', async () => {
  // New unresolved message from another tab: a new offer exists, so the reviewed version is outdated.
  const a = await h.conversationWithOffer(app.base, tokens.P3, 'speak to a human');
  await h.send(app.base, tokens.P3, a.convId, 'Can you book my flight to the conference?');
  const tab = await h.confirm(app.base, tokens.P3, a.convId, a.preview.preview_version);
  assert.equal(tab.body.error, 'preview_outdated');
  assert.equal(tab.body.details.preview.messages.length, 4);
  assert.equal((await h.counters(jira.url, a.convId)).create_attempts, 0);
  const ok1 = await h.confirm(app.base, tokens.P3, a.convId, tab.body.details.preview.preview_version);
  assert.equal(ok1.status, 201);
  // New resolved message: the old offer expired (contract step 6), so nothing is offered any more.
  const a2 = await h.conversationWithOffer(app.base, tokens.P3, 'speak to a human');
  await h.send(app.base, tokens.P3, a2.convId, 'Hello');
  assert.equal((await h.confirm(app.base, tokens.P3, a2.convId, a2.preview.preview_version)).body.error, 'escalation_not_offered');
  // Ticket text change (fixture edit of the assistant reply).
  const b = await h.conversationWithOffer(app.base, tokens.P1, 'I was charged twice');
  const row = app.db.prepare("SELECT id FROM messages WHERE conversation_id = ? AND role = 'assistant'").get(b.convId);
  app.db.prepare("UPDATE messages SET body = body || ' (edited)' WHERE id = ?").run(row.id);
  const outdated = await h.confirm(app.base, tokens.P1, b.convId, b.preview.preview_version);
  assert.equal(outdated.status, 409);
  assert.equal(outdated.body.error, 'preview_outdated');
  assert.equal(outdated.body.message, 'This conversation changed. Please review the details again.');
  assert.notEqual(outdated.body.details.preview.preview_version, b.preview.preview_version);
  assert.equal((await h.counters(jira.url, b.convId)).create_attempts, 0);
  assert.equal(h.escalationRow(app.db, b.convId), undefined);
  assert.equal(h.events(app.db, b.convId).length, 0);

  // Membership change: P1's balance from $0.00 to $25.00.
  const c = await h.conversationWithOffer(app.base, tokens.P1, 'Can you book my flight to the conference?');
  app.db.prepare("UPDATE members SET balance_due_cents = 2500, balance_due_date = '2030-01-01' WHERE member_number = 'M-10432'").run();
  const changed = await h.confirm(app.base, tokens.P1, c.convId, c.preview.preview_version);
  assert.equal(changed.body.error, 'preview_outdated');
  assert.equal(changed.body.details.preview.member.balance_due, '$25.00');
  assert.equal((await h.counters(jira.url, c.convId)).create_attempts, 0);
  const ok = await h.confirm(app.base, tokens.P1, c.convId, changed.body.details.preview.preview_version);
  assert.equal(ok.status, 201);
  const sent = (await (await fetch(`${jira.url}/__control/requests`)).json()).requests.at(-1);
  assert.ok(sent.description.includes('Outstanding balance: $25.00'));
  app.db.prepare("UPDATE members SET balance_due_cents = 0, balance_due_date = NULL WHERE member_number = 'M-10432'").run();

  // Worked-out value: P2's expiration moves into the past (Expiring soon -> Grace period).
  const d = await h.conversationWithOffer(app.base, tokens.P2, 'speak to a human');
  assert.equal(d.preview.member.status, 'Expiring soon');
  const exp = app.db.prepare("SELECT expiration_date FROM members WHERE member_number = 'M-11873'").get().expiration_date;
  app.db.prepare("UPDATE members SET expiration_date = date('now', 'localtime', '-5 days') WHERE member_number = 'M-11873'").run();
  const status = await h.confirm(app.base, tokens.P2, d.convId, d.preview.preview_version);
  assert.equal(status.body.error, 'preview_outdated');
  assert.equal(status.body.details.preview.member.status, 'Grace period');
  assert.equal((await h.counters(jira.url, d.convId)).create_attempts, 0);
  app.db.prepare("UPDATE members SET expiration_date = ? WHERE member_number = 'M-11873'").run(exp);
});

test('10 simultaneous confirms produce exactly one create attempt', async () => {
  await mode({ create_delay_ms: 300 });
  const { convId, preview } = await h.conversationWithOffer(app.base, tokens.P1);
  const results = await Promise.all(Array.from({ length: 10 }, () => h.confirm(app.base, tokens.P1, convId, preview.preview_version)));
  const codes = results.map((r) => r.status).sort();
  assert.equal(codes.filter((c) => c === 201).length, 1);
  assert.ok(results.every((r) => [200, 201, 202].includes(r.status)));
  assert.ok(results.filter((r) => r.status === 202).every((r) => r.body.escalation.state === 'in_progress' && r.body.escalation.poll_after_ms === 2000));
  const key = results.find((r) => r.status === 201).body.escalation.jira_issue_key;
  const status = await h.req(app.base, 'GET', `/conversations/${convId}/escalation`, { token: tokens.P1 });
  assert.equal(status.body.escalation.jira_issue_key, key);
  assert.deepEqual(await h.counters(jira.url, convId), { marker: `MA-${convId}`, create_attempts: 1, tickets_created: 1 });
  assert.equal(h.escalationRow(app.db, convId).attempt_count, 1);
});

test('definite failures (400, 401, connection refused) are retryable; a retry creates one ticket', async () => {
  await mode({ create: 'reject_400' });
  const { convId, preview } = await h.conversationWithOffer(app.base, tokens.P4, 'speak to a human');
  const res = await h.confirm(app.base, tokens.P4, convId, preview.preview_version);
  assert.equal(res.status, 502);
  assert.equal(res.body.error, 'jira_unavailable');
  assert.equal(res.body.message, "We couldn't reach the support system. Please try again in a moment.");
  assert.deepEqual(res.body.details.escalation.failure, { code: 'jira_rejected', retryable: true });
  assert.equal(res.body.details.escalation.actions.can_confirm, true);
  assert.equal(res.body.details.escalation.jira_issue_key, null);

  await mode({});
  const retryPreview = (await h.req(app.base, 'GET', `/conversations/${convId}/escalation/preview`, { token: tokens.P4 })).body;
  assert.equal(retryPreview.reason.code, 'human_requested');
  const retry = await h.confirm(app.base, tokens.P4, convId, retryPreview.preview_version);
  assert.equal(retry.status, 201);
  assert.equal(retry.body.escalation.attempt_count, 2);
  assert.deepEqual(await h.counters(jira.url, convId), { marker: `MA-${convId}`, create_attempts: 2, tickets_created: 1 });

  await mode({ create: 'reject_401' });
  const two = await h.conversationWithOffer(app.base, tokens.P4, 'speak to a human');
  assert.equal((await h.confirm(app.base, tokens.P4, two.convId, two.preview.preview_version)).body.details.escalation.failure.code, 'jira_rejected');

  const dead = await h.startStandin();
  await dead.close();
  const offline = await h.startApp({ jiraUrl: dead.url, dbPath: app.dbPath });
  try {
    const t = await h.login(offline.base, h.P.P3);
    const three = await h.conversationWithOffer(offline.base, t, 'speak to a human');
    const r = await h.confirm(offline.base, t, three.convId, three.preview.preview_version);
    assert.equal(r.status, 502);
    assert.equal(r.body.details.escalation.failure.code, 'jira_unreachable');
  } finally { await offline.close(); }
});

for (const [create, created] of [['create_then_timeout', 1], ['timeout', 0], ['error_500', 0], ['create_then_drop', 1], ['success_no_key', 1]]) {
  test(`${create} becomes uncertain; later confirms never create (tickets created ${created})`, async () => {
    await mode({ create });
    const { convId, preview } = await h.conversationWithOffer(app.base, tokens.P2, 'speak to a human');
    const res = await h.confirm(app.base, tokens.P2, convId, preview.preview_version);
    assert.equal(res.status, 202);
    const e = res.body.escalation;
    assert.equal(e.state, 'uncertain');
    assert.equal(e.jira_issue_key, null);
    assert.deepEqual(e.actions, { can_confirm: false, can_check_again: true });
    assert.equal(e.uncertain.contact_office, false);
    await mode({});
    const again = await h.confirm(app.base, tokens.P2, convId, preview.preview_version);
    assert.equal(again.status, 202);
    assert.equal(again.body.escalation.state, 'uncertain');
    assert.equal((await h.req(app.base, 'GET', `/conversations/${convId}/escalation/preview`, { token: tokens.P2 })).body.error, 'escalation_pending');
    const msg = (await h.send(app.base, tokens.P2, convId, 'speak to a human')).body.assistant_message;
    assert.equal(msg.body, 'This conversation is already being sent to the support team.');
    assert.deepEqual(await h.counters(jira.url, convId), { marker: `MA-${convId}`, create_attempts: 1, tickets_created: created });
    assert.equal(h.escalationRow(app.db, convId).attempt_count, 1);
  });
}

test('a late success after the attempt went stale-uncertain is kept (late_success)', async () => {
  await mode({ create_delay_ms: 1500, search: 'empty' });
  const { convId, preview } = await h.conversationWithOffer(app.base, tokens.P3, 'speak to a human');
  const pending = h.confirm(app.base, tokens.P3, convId, preview.preview_version);
  await new Promise((r) => setTimeout(r, 400));
  app.clock.advance(3 * 60 * 1000);
  const stale = await h.confirm(app.base, tokens.P3, convId, preview.preview_version);
  assert.equal(stale.body.escalation.state, 'uncertain');
  const late = await pending;
  app.clock.advance(-3 * 60 * 1000);
  assert.equal(late.status, 201);
  assert.equal(late.body.escalation.state, 'created');
  assert.ok(h.events(app.db, convId).some((e) => e.event === 'late_success'));
  assert.deepEqual(await h.counters(jira.url, convId), { marker: `MA-${convId}`, create_attempts: 1, tickets_created: 1 });
});

test('separate conversations get separate tickets (Story 18)', async () => {
  const a = await h.conversationWithOffer(app.base, tokens.P5, 'speak to a human');
  const b = await h.conversationWithOffer(app.base, tokens.P5, 'speak to a human');
  const ka = (await h.confirm(app.base, tokens.P5, a.convId, a.preview.preview_version)).body.escalation.jira_issue_key;
  const kb = (await h.confirm(app.base, tokens.P5, b.convId, b.preview.preview_version)).body.escalation.jira_issue_key;
  assert.notEqual(ka, kb);
  for (const id of [a.convId, b.convId]) assert.deepEqual(await h.counters(jira.url, id), { marker: `MA-${id}`, create_attempts: 1, tickets_created: 1 });
});

test('not configured: 503, attempt_count 0, a not_configured event, and nothing sent', async () => {
  const bare = await h.startApp({ dbPath: app.dbPath });
  try {
    const t = await h.login(bare.base, h.P.P1);
    assert.equal((await h.req(bare.base, 'GET', '/health')).body.escalation_configured, false);
    const { convId, preview } = await h.conversationWithOffer(bare.base, t);
    const res = await h.confirm(bare.base, t, convId, preview.preview_version);
    assert.equal(res.status, 503);
    assert.equal(res.body.error, 'escalation_not_configured');
    assert.equal(res.body.message, "Escalation isn't set up yet, so we couldn't create a ticket. Please contact the membership office directly.");
    assert.equal(res.body.details.escalation.state, 'failed');
    assert.equal(res.body.details.escalation.attempt_count, 0);
    assert.deepEqual(res.body.details.escalation.failure, { code: 'jira_not_configured', retryable: true });
    assert.deepEqual(h.events(bare.db, convId).map((e) => e.event), ['not_configured']);
    assert.equal((await h.counters(jira.url, convId)).create_attempts, 0);
  } finally { await bare.close(); }
});
