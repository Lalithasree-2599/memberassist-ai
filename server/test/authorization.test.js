// Story 5: members only ever see their own data. Another member's
// conversation is indistinguishable from a missing or malformed ID, and a
// refused request reads, writes, records and calls Jira for nothing.

const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const h = require('./helpers');

let jira;
let app;
let p1;
let p2;
let offerConv; // P2's conversation with an open offer
let uncertainConv; // P2's conversation with an uncertain escalation older than 2 minutes

const jiraState = async () => (await fetch(`${jira.url}/__control/state`)).json();
const snapshot = (convId) => ({
  escalation: h.escalationRow(app.db, convId) || null,
  events: h.events(app.db, convId),
  messages: app.db.prepare('SELECT id, escalation_offer_state FROM messages WHERE conversation_id = ? ORDER BY id').all(convId),
});

test.before(async () => {
  jira = await h.startStandin();
  app = await h.startApp({ jiraUrl: jira.url });
  p1 = await h.login(app.base, h.P.P1);
  p2 = await h.login(app.base, h.P.P2);
  offerConv = (await h.conversationWithOffer(app.base, p2)).convId;
  const u = await h.conversationWithOffer(app.base, p2, 'I want to talk to a person');
  await h.jiraControl(jira.url, 'mode', { create: 'error_500' });
  const res = await h.confirm(app.base, p2, u.convId, u.preview.preview_version);
  assert.equal(res.body.escalation.state, 'uncertain');
  await h.jiraControl(jira.url, 'mode', { create: 'success' });
  h.ageAttempt(app.db, u.convId, 3 * 60 * 1000);
  uncertainConv = u.convId;
});
test.after(async () => { await app.close(); await jira.close(); });

async function sameAs404(method, path, body) {
  const theirs = await h.req(app.base, method, path(offerConv), { token: p1, body });
  const madeUp = await h.req(app.base, method, path('AAAAAAAAAAAA'), { token: p1, body });
  const malformed = await h.req(app.base, method, path('1'), { token: p1, body });
  for (const r of [theirs, madeUp, malformed]) {
    assert.equal(r.status, 404, `${method} ${path('X')}`);
    assert.deepEqual(r.body, { error: 'not_found', message: 'Conversation not found.' });
  }
  assert.equal(theirs.text, madeUp.text);
  assert.equal(theirs.headers.get('content-length'), madeUp.headers.get('content-length'));
  assert.equal(theirs.headers.get('content-type'), madeUp.headers.get('content-type'));
}

test("another member's conversation, a made-up ID and a malformed ID give identical 404s on every endpoint", async () => {
  const before = snapshot(offerConv);
  const calls = (await jiraState()).calls;
  await sameAs404('GET', (id) => `/conversations/${id}`);
  await sameAs404('POST', (id) => `/conversations/${id}/messages`, { body: 'Hello' });
  await sameAs404('POST', (id) => `/conversations/${id}/escalation-offer/decline`, { message_id: before.messages[1].id });
  await sameAs404('GET', (id) => `/conversations/${id}/escalation/preview`);
  await sameAs404('POST', (id) => `/conversations/${id}/escalation`, { preview_version: `sha256:${'a'.repeat(64)}` });
  await sameAs404('GET', (id) => `/conversations/${id}/escalation`);
  await sameAs404('POST', (id) => `/conversations/${id}/escalation/reconcile`);
  assert.deepEqual(snapshot(offerConv), before);
  assert.deepEqual((await jiraState()).calls, calls);
  assert.equal((await h.counters(jira.url, offerConv)).create_attempts, 0);
});

test("confirm on another member's conversation with any body creates nothing and calls Jira for nothing", async () => {
  const before = snapshot(offerConv);
  for (const body of [{ preview_version: `sha256:${'b'.repeat(64)}` }, {}, { preview_version: 'junk' }]) {
    const res = await h.req(app.base, 'POST', `/conversations/${offerConv}/escalation`, { token: p1, body });
    assert.equal(res.status, 404);
  }
  assert.deepEqual(snapshot(offerConv), before);
  assert.equal(h.escalationRow(app.db, offerConv), undefined);
  assert.equal((await h.counters(jira.url, offerConv)).create_attempts, 0);
});

test("reconcile on another member's old uncertain escalation: 404, no search, nothing changed", async () => {
  const before = snapshot(uncertainConv);
  const searches = (await jiraState()).calls.search;
  const res = await h.req(app.base, 'POST', `/conversations/${uncertainConv}/escalation/reconcile`, { token: p1 });
  assert.equal(res.status, 404);
  assert.equal((await jiraState()).calls.search, searches);
  assert.deepEqual(snapshot(uncertainConv), before);
});

test('no session or an expired session: 401 on every protected endpoint, and nothing changes', async () => {
  const claims = jwt.decode(p1);
  const expired = jwt.sign({ sub: claims.sub, mid: claims.mid, iat: claims.iat - 9 * 3600, exp: claims.iat - 3600 }, app.env.JWT_SECRET);
  const before = snapshot(offerConv);
  const routes = [
    ['GET', '/me/membership'], ['GET', '/conversations'], ['POST', '/conversations'],
    ['GET', `/conversations/${offerConv}`], ['POST', `/conversations/${offerConv}/messages`],
    ['POST', `/conversations/${offerConv}/escalation-offer/decline`], ['GET', `/conversations/${offerConv}/escalation/preview`],
    ['POST', `/conversations/${offerConv}/escalation`], ['GET', `/conversations/${offerConv}/escalation`],
    ['POST', `/conversations/${offerConv}/escalation/reconcile`],
  ];
  for (const [method, path] of routes) {
    const body = method === 'POST' ? { body: 'x', message_id: 1 } : undefined;
    const none = await h.req(app.base, method, path, { body });
    assert.equal(none.status, 401, `${method} ${path}`);
    assert.equal(none.body.error, 'unauthenticated');
    const old = await h.req(app.base, method, path, { token: expired, body });
    assert.equal(old.body.error, 'session_expired', `${method} ${path}`);
  }
  // Even an oversized or broken body is refused as unauthenticated first.
  const big = await h.req(app.base, 'POST', `/conversations/${offerConv}/messages`, { raw: '{"body":' });
  assert.equal(big.status, 401);
  assert.deepEqual(snapshot(offerConv), before);
});

test("P1 sees only P1's conversations, and IDs are random 12-character strings", async () => {
  const mine = await h.newConversation(app.base, p1);
  await h.send(app.base, p1, mine, 'Hello');
  const list = (await h.req(app.base, 'GET', '/conversations', { token: p1 })).body.conversations;
  const p1Member = jwt.decode(p1).mid;
  for (const c of list) {
    assert.match(c.id, /^[A-Za-z0-9_-]{12}$/);
    assert.equal(app.db.prepare('SELECT member_id FROM conversations WHERE id = ?').get(c.id).member_id, p1Member);
  }
  assert.ok(!list.some((c) => c.id === offerConv || c.id === uncertainConv));
});

test("extra IDs in a confirm body are ignored; only the member's own conversation is affected", async () => {
  const p2Member = jwt.decode(p2).mid;
  const { convId, preview } = await h.conversationWithOffer(app.base, p1);
  const before = snapshot(offerConv);
  const res = await h.req(app.base, 'POST', `/conversations/${convId}/escalation`, {
    token: p1, body: { preview_version: preview.preview_version, member_id: p2Member, conversation_id: offerConv },
  });
  assert.equal(res.status, 201);
  assert.equal(h.escalationRow(app.db, convId).member_id, jwt.decode(p1).mid);
  assert.deepEqual(snapshot(offerConv), before);
});
