// Stories 4 (profiles), 6-13, 17 and 18: backend-observable criteria.

const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, req, login, newConversation, send, P } = require('./helpers');
const { addDays, localDate } = require('../lib/dates');
const { formatDate } = require('../lib/format');

let app;
const tokens = {};
let today;
test.before(async () => {
  app = await startApp();
  for (const [k, email] of Object.entries(P)) tokens[k] = await login(app.base, email);
  today = localDate(new Date());
});
test.after(() => app.close());

const ask = async (persona, text) => {
  const id = await newConversation(app.base, tokens[persona]);
  return (await send(app.base, tokens[persona], id, text)).body.assistant_message;
};
const profile = async (persona) => (await req(app.base, 'GET', '/me/membership', { token: tokens[persona] })).body;

test('membership profiles match the persona table', async () => {
  const expect = {
    P1: ['Professional', 'active', 75, 'annual', 29500, 0, 'eligible'],
    P2: ['Early Career', 'expiring_soon', 20, 'monthly', 1313, 0, 'eligible'],
    P3: ['Fellow', 'grace_period', -10, 'quarterly', 10171, 0, 'eligible'],
    P4: ['Professional', 'lapsed', -75, 'monthly', 2581, 2581, 'blocked'],
    P5: ['Student', 'expiring_soon', 30, 'annual', 7500, 0, 'blocked'],
  };
  for (const [k, [cat, status, days, plan, inst, bal, outcome]] of Object.entries(expect)) {
    const p = await profile(k);
    assert.equal(p.as_of, today);
    assert.equal(p.category.name, cat, k);
    assert.equal(p.status.code, status, k);
    assert.equal(p.expiration_date, addDays(today, days), k);
    assert.equal(p.days_until_expiration, days, k);
    assert.equal(p.payment_plan.code, plan, k);
    assert.equal(p.payment_plan.installment_cents, inst, k);
    assert.equal(p.balance.due_cents, bal, k);
    assert.equal(p.renewal.outcome, outcome, k);
  }
  const p4 = await profile('P4');
  assert.equal(p4.balance.due_date, addDays(today, -40));
  assert.equal(p4.balance.overdue, true);
  assert.deepEqual(p4.renewal.blocking_reasons, ['outstanding_balance']);
  const p5 = await profile('P5');
  assert.deepEqual(p5.renewal.blocking_reasons, ['student_verification_expired']);
  const p1 = await profile('P1');
  assert.equal(p1.member_number, 'M-10432');
  assert.equal(p1.renewal.window_opens_on, addDays(p1.expiration_date, -90));
  assert.equal(p1.benefits.length, 3);
});

test('the profile ignores member IDs supplied in the query', async () => {
  const p2 = await profile('P2');
  const res = await req(app.base, 'GET', `/me/membership?member_id=${p2.member_number}&mid=x`, { token: tokens.P1 });
  assert.equal(res.body.email, P.P1);
});

test('chat: sending a message stores it with a reply, sets the title, and lists it first', async () => {
  const id = await newConversation(app.base, tokens.P1);
  const res = await send(app.base, tokens.P1, id, '  Hello  ');
  assert.equal(res.status, 201);
  assert.equal(res.body.member_message.body, 'Hello');
  assert.equal(res.body.member_message.intent, null);
  assert.equal(res.body.assistant_message.intent, 'greeting');
  assert.equal(res.body.assistant_message.resolved, true);
  assert.equal(res.body.conversation.title, 'Hello');
  const list = await req(app.base, 'GET', '/conversations', { token: tokens.P1 });
  assert.equal(list.body.conversations[0].id, id);
  assert.equal(list.body.conversations[0].message_count, 2);
  assert.equal(list.body.conversations[0].escalation, null);
  const detail = await req(app.base, 'GET', `/conversations/${id}`, { token: tokens.P1 });
  assert.deepEqual(detail.body.messages.map((m) => m.role), ['member', 'assistant']);
});

test('message validation: empty, spaces-only and over 1,000 characters are refused', async () => {
  const id = await newConversation(app.base, tokens.P1);
  for (const body of ['', '   ', 'x'.repeat(1001)]) {
    const res = await send(app.base, tokens.P1, id, body);
    assert.equal(res.status, 400);
    assert.equal(res.body.error, 'validation_failed');
    assert.equal(res.body.message, 'Messages must be between 1 and 1,000 characters.');
  }
  assert.equal((await send(app.base, tokens.P1, id, 'x'.repeat(1000))).status, 201);
  const long = await req(app.base, 'GET', `/conversations/${id}`, { token: tokens.P1 });
  assert.equal(long.body.conversation.title.length, 80);
  assert.ok(long.body.conversation.title.endsWith('…'));
});

test('status and expiration replies (Story 7)', async () => {
  const p1 = await profile('P1');
  const r1 = await ask('P1', "What's my membership status?");
  for (const s of ['Professional', 'Active', formatDate(p1.expiration_date)]) assert.ok(r1.body.includes(s), s);
  const r2 = await ask('P2', 'When does my membership expire?');
  assert.match(r2.body, /expiring soon/);
  assert.ok(r2.body.includes(formatDate(addDays(today, 20))));
  const r3 = await ask('P3', 'Am I still a member?');
  assert.match(r3.body, /grace period/);
  assert.ok(r3.body.includes(formatDate(addDays(today, -10))));
  assert.match(r3.body, /voting rights and member event rates are paused until you renew/);
  const r4 = await ask('P4', "What's my status?");
  assert.match(r4.body, /lapsed/);
  assert.match(r4.body, /benefits are inactive/);
});

test('regression: status replies agree with renewal eligibility for every persona (P5 Marcus Okafor)', async () => {
  for (const k of ['P1', 'P2', 'P3', 'P4', 'P5']) {
    const p = await profile(k);
    for (const q of ["What's my membership status?", 'When does my membership expire?']) {
      const r = await ask(k, q);
      if (!p.renewal.eligible) assert.doesNotMatch(r.body, /You can renew now|eligible to renew/, `${k}: ${r.body}`);
    }
  }
  const r5 = await ask('P5', "What's my membership status?");
  assert.match(r5.body, /expiring soon/);
  assert.doesNotMatch(r5.body, /You can renew now/);
  assert.match(r5.body, /student verification expired/);
  const r2 = await ask('P2', "What's my membership status?");
  assert.match(r2.body, /You can renew now\./);
  const r4 = await ask('P4', "What's my status?");
  assert.match(r4.body, /can't renew until your outstanding balance of \$25\.81 is cleared/);
});

test('renewal replies (Story 8)', async () => {
  const r1 = await ask('P1', 'Can I renew?');
  assert.match(r1.body, /eligible to renew/);
  assert.ok(r1.body.includes('$295.00'));
  const r3 = await ask('P3', 'Can I renew my membership?');
  assert.match(r3.body, /eligible/);
  assert.match(r3.body, /no reinstatement fee/);
  const r4 = await ask('P4', 'Can I renew?');
  assert.ok(r4.body.includes('$25.81'));
  assert.match(r4.body, /isn't available in the app/);
  assert.equal(r4.escalation_offer, null);
  const r5 = await ask('P5', 'Can I renew at the student rate?');
  assert.match(r5.body, /Student category because your student verification expired/);
  assert.deepEqual(r5.escalation_offer, { state: 'open', reason: { code: 'student_verification_expired', label: 'Student verification expired' } });
  assert.equal(r5.resolved, false);
});

test('dues replies (Story 9)', async () => {
  const r1 = await ask('P1', 'How much are my dues?');
  for (const s of ['$295.00', 'annual plan', '$0.00']) assert.ok(r1.body.includes(s), s);
  const r2 = await ask('P2', 'What do I pay each month?');
  for (const s of ['monthly plan', '$13.13 per month', '$0.00']) assert.ok(r2.body.includes(s), s);
  const r3 = await ask('P3', 'What are my dues?');
  for (const s of ['quarterly plan', '$101.71 per quarter']) assert.ok(r3.body.includes(s), s);
  const r4 = await ask('P4', 'Do I owe anything?');
  for (const s of ['overdue balance of $25.81', formatDate(addDays(today, -40)), "can't be made in the app"]) assert.ok(r4.body.includes(s), s);
});

test('benefits replies (Story 10)', async () => {
  const r1 = await ask('P1', 'What are my benefits?');
  for (const b of (await profile('P1')).benefits) assert.ok(r1.body.includes(b.title), b.title);
  const r3 = await ask('P3', 'What benefits do I have?');
  assert.match(r3.body, /Voting rights \(paused until you renew\)/);
  assert.match(r3.body, /Annual conference member rate \(paused until you renew\)/);
  assert.match(r3.body, /Continuing education library\n|Continuing education library$/);
  const r4 = await ask('P4', 'What benefits do I get?');
  assert.match(r4.body, /inactive until you reinstate/);
  const r5 = await ask('P5', 'What are my benefits?');
  assert.ok(r5.body.includes('Student conference rate'));
  assert.ok(!r5.body.includes('Voting rights'));
});

test('policy questions and unknown questions (Story 11)', async () => {
  const grace = app.db.prepare("SELECT answer FROM knowledge_articles WHERE title = 'How long is the grace period?'").get();
  assert.ok((await ask('P1', 'how long is the grace period')).body.includes(grace.answer));
  const cat = app.db.prepare("SELECT answer FROM knowledge_articles WHERE title = 'Changing your membership category'").get();
  assert.ok((await ask('P1', 'How do I change my membership category?')).body.includes(cat.answer));
  const unknown = await ask('P1', 'Can you book my flight to the conference?');
  assert.ok(unknown.body.startsWith("I'm not able to answer that one."));
  assert.equal(unknown.escalation_offer.state, 'open');
  assert.equal(unknown.escalation_offer.reason.code, 'no_match');
});

test('offers: billing disputes and human requests; new messages expire older offers (Stories 12, 13)', async () => {
  const id = await newConversation(app.base, tokens.P1);
  const a = (await send(app.base, tokens.P1, id, 'I was charged twice')).body.assistant_message;
  assert.equal(a.escalation_offer.reason.code, 'billing_dispute');
  const b = (await send(app.base, tokens.P1, id, 'I want to talk to a person')).body.assistant_message;
  assert.ok(b.body.startsWith('I can pass this to the membership support team.'));
  assert.deepEqual(b.escalation_offer.reason, { code: 'human_requested', label: 'Member requested a human' });
  const detail = (await req(app.base, 'GET', `/conversations/${id}`, { token: tokens.P1 })).body;
  const offers = detail.messages.filter((m) => m.escalation_offer).map((m) => m.escalation_offer.state);
  assert.deepEqual(offers, ['expired', 'open']);
});

test('declining an offer persists, is idempotent, never escalates, and a later offer can appear (Stories 12, 21)', async () => {
  const id = await newConversation(app.base, tokens.P1);
  const offer = (await send(app.base, tokens.P1, id, 'speak to a human')).body.assistant_message;
  const url = `/conversations/${id}/escalation-offer/decline`;
  const res = await req(app.base, 'POST', url, { token: tokens.P1, body: { message_id: offer.id } });
  assert.equal(res.status, 200);
  assert.equal(res.body.declined_message_id, offer.id);
  assert.equal(res.body.acknowledgement_message.body, 'No problem. Ask me anything else.');
  assert.equal(res.body.acknowledgement_message.intent, 'decline_ack');
  const again = await req(app.base, 'POST', url, { token: tokens.P1, body: { message_id: offer.id } });
  assert.equal(again.status, 200);
  assert.equal(again.body.acknowledgement_message, null);
  const detail = (await req(app.base, 'GET', `/conversations/${id}`, { token: tokens.P1 })).body;
  assert.equal(detail.messages.find((m) => m.id === offer.id).escalation_offer.state, 'declined');
  assert.equal(detail.escalation, null);
  assert.equal(app.db.prepare('SELECT COUNT(*) n FROM escalations WHERE conversation_id = ?').get(id).n, 0);
  const later = (await send(app.base, tokens.P1, id, 'Can you book my flight to the conference?')).body.assistant_message;
  assert.equal(later.escalation_offer.state, 'open');

  assert.equal((await req(app.base, 'POST', url, { token: tokens.P1, body: {} })).status, 400);
  assert.equal((await req(app.base, 'POST', url, { token: tokens.P1, body: { message_id: '12' } })).status, 400);
  assert.equal((await req(app.base, 'POST', url, { token: tokens.P1, body: { message_id: 99999999 } })).status, 404);
  const noOffer = await req(app.base, 'POST', url, { token: tokens.P1, body: { message_id: res.body.acknowledgement_message.id } });
  assert.equal(noOffer.status, 409);
  assert.deepEqual(noOffer.body, { error: 'offer_not_open', message: 'This offer is no longer available.' });
  await send(app.base, tokens.P1, id, 'Hello');
  const expired = await req(app.base, 'POST', url, { token: tokens.P1, body: { message_id: later.id } });
  assert.equal(expired.body.error, 'offer_not_open');
});

test('new conversations: one empty conversation at most, empty ones are not listed (Story 18)', async () => {
  const token = tokens.P4;
  const first = await req(app.base, 'POST', '/conversations', { token });
  assert.equal(first.status, 201);
  assert.equal(first.body.reused, false);
  assert.deepEqual(first.body.messages, []);
  assert.equal(first.body.escalation, null);
  assert.equal(first.body.conversation.title, null);
  assert.match(first.body.conversation.id, /^[A-Za-z0-9_-]{12}$/);
  const second = await req(app.base, 'POST', '/conversations', { token, body: {} });
  assert.equal(second.status, 200);
  assert.equal(second.body.reused, true);
  assert.equal(second.body.conversation.id, first.body.conversation.id);
  const list = await req(app.base, 'GET', '/conversations', { token });
  assert.ok(!list.body.conversations.some((c) => c.id === first.body.conversation.id));
});

test('history: conversations are listed newest first (Story 17)', async () => {
  const token = tokens.P2;
  const ids = [];
  for (const q of ['Hello', 'What are my dues?', 'What are my benefits?']) {
    const id = await newConversation(app.base, token);
    await send(app.base, token, id, q);
    ids.push(id);
    app.clock.advance(1000);
  }
  const list = (await req(app.base, 'GET', '/conversations', { token: await login(app.base, P.P2) })).body.conversations;
  assert.deepEqual(list.slice(0, 3).map((c) => c.id), ids.reverse());
  assert.equal(list[0].title, 'What are my benefits?');
});
