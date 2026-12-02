// Regression: basic typo tolerance in intent matching (no LLM).
// Bug: "What are my benfits?" wasn't recognised and was offered escalation.

const test = require('node:test');
const assert = require('node:assert/strict');
const { seed } = require('../db/seed');
const { openDb } = require('../db/connection');
const { tempDbPath, startApp, login, newConversation, send, req, P } = require('./helpers');
const { classify } = require('../services/intentService');
const { correctWord, editDistance } = require('../services/spelling');
const { listArticles } = require('../services/knowledgeService');

let articles;
test.before(() => {
  const dbPath = tempDbPath();
  seed({ dbPath, log: () => {} });
  const db = openDb(dbPath);
  articles = listArticles(db);
  db.close();
});

// [message with typo, expected intent, expected reason or null]
const TYPOS = [
  ['What are my benfits?', 'benefits'],
  ['what are my benifits', 'benefits'],
  ['beneifts?', 'benefits'],
  ['Can I renwe?', 'renewal_eligibility'],
  ['Can I renwal my membership', 'renewal_eligibility'],
  ['am i elligible to renew', 'renewal_eligibility'],
  ['When does my membrship expire', 'expiration'],
  ['whats my expiraton date', 'expiration'],
  ['what is my membership staus', 'status'],
  ['How much are my duse', 'dues'],
  ['what is my ballance', 'dues'],
  ['I want to speek to a persn', 'human_request'],
  ['talk to a humen', 'human_request'],
  ['I was chargd twice', 'dues', 'billing_dispute'],
  ['Hw long is the grace peroid', 'knowledge'],
  ['Can I trnasfer my membership', 'knowledge'],
  ['helo', 'greeting'],
];

test('common misspellings reach the intended topic', () => {
  for (const [q, intent, reason] of TYPOS) {
    const c = classify(q, articles);
    assert.equal(c.intent, intent, `${q} -> ${c.intent} (${JSON.stringify(c.corrections)})`);
    if (reason) assert.equal(c.reason, reason, q);
    assert.ok(c.corrections.length > 0, `${q} should record a correction`);
  }
});

test('correctly spelled sentences are never changed', () => {
  const clean = [
    'Does my membership include journal access?', 'Can you book my flight to the conference?',
    'What time does the office open?', 'I feel like my balance is wrong', 'Please update my email address',
    'Will my card arrive soon?', 'Can I bring a guest to the gala?', 'My name changed after marriage',
    'How do I reset my password?', "What's my membership status?", 'When does my membership end?',
    'Can I pause my membership?',
  ];
  for (const q of clean) assert.deepEqual(classify(q, articles).corrections, [], q);
});

test('unrelated questions still go unresolved, so a typo never invents an answer', () => {
  for (const q of ['Can you book my flight to the conference?', 'Is there parking at the venue?', 'Who is the president?']) {
    assert.equal(classify(q, articles).intent, 'unknown', q);
  }
});

test('edit distance counts insertions, deletions, substitutions and swaps as one edit', () => {
  assert.equal(editDistance('benfits', 'benefits', 2), 1);
  assert.equal(editDistance('benifits', 'benefits', 2), 1);
  assert.equal(editDistance('beneifts', 'benefits', 2), 1);
  assert.equal(editDistance('renwe', 'renew', 2), 1);
  assert.equal(editDistance('renew', 'review', 1), 2); // gives up past the limit
});

test('safety limits: short words, common words, first letter and cross-topic ties', () => {
  const kw = (group, standalone = true) => ({ group, standalone });
  const keywords = new Map([['dues', kw('dues')], ['due', kw('dues', false)], ['fees', kw('dues')], ['feed', kw('benefits')], ['renew', kw('renewal')]]);
  const none = new Set();
  assert.equal(correctWord('duz', keywords, none), null, 'words under 4 letters are left alone');
  assert.equal(correctWord('does', keywords, none), null, 'a common English word is never corrected');
  assert.equal(correctWord('menew', keywords, none), null, 'the first letter must match');
  assert.equal(correctWord('feeq', keywords, none), null, 'equally close keywords from different topics: skip');
  assert.equal(correctWord('renwe', keywords, none), 'renew');
  assert.equal(correctWord('duse', keywords, none), 'dues', 'a word that scores on its own beats a phrase-only word');
  assert.equal(correctWord('renwe', keywords, new Set(['renwe'])), null, 'known words (FAQ text) are left alone');
});

test('over HTTP: a misspelled question is answered and the stored message keeps the original text', async () => {
  const app = await startApp();
  try {
    const token = await login(app.base, P.P1);
    const id = await newConversation(app.base, token);
    const reply = (await send(app.base, token, id, 'What are my benfits?')).body.assistant_message;
    assert.equal(reply.intent, 'benefits');
    assert.equal(reply.escalation_offer, null);
    assert.match(reply.body, /Professional membership includes/);
    const detail = await req(app.base, 'GET', `/conversations/${id}`, { token });
    assert.equal(detail.body.messages[0].body, 'What are my benfits?');
  } finally {
    await app.close();
  }
});
