// The scripted 30-question set (PRD goal 2). Runs every question for all five
// personas through intentService + responderService and reports the
// self-service rate: expected topic answered, with no escalation offer.
// Target: at least 80%.

const test = require('node:test');
const assert = require('node:assert/strict');
const { seed } = require('../db/seed');
const { openDb } = require('../db/connection');
const { tempDbPath } = require('./helpers');
const { classify } = require('../services/intentService');
const { respond } = require('../services/responderService');
const { getProfile } = require('../services/memberService');
const { listArticles } = require('../services/knowledgeService');
const { localDate } = require('../lib/dates');

// [question, expected intent]
const QUESTIONS = [
  ["What's my membership status?", 'status'],
  ['Am I still a member?', 'status'],
  ['Is my membership active?', 'status'],
  ['Am I in good standing?', 'status'],
  ['When does my membership expire?', 'expiration'],
  ["What's my expiration date?", 'expiration'],
  ['How long is my membership valid until?', 'expiration'],
  ['Can I renew now?', 'renewal_eligibility'],
  ['Am I eligible to renew?', 'renewal_eligibility'],
  ['Can I renew my membership?', 'renewal_eligibility'],
  ['How much are my dues?', 'dues'],
  ['What do I pay each month?', 'dues'],
  ['Do I owe anything?', 'dues'],
  ["What's my outstanding balance?", 'dues'],
  ['How much does my membership cost per year?', 'dues'],
  ['What are my benefits?', 'benefits'],
  ['What benefits do I have?', 'benefits'],
  ['What perks come with my membership?', 'benefits'],
  ['How long is the grace period?', 'knowledge'],
  ['How do I change my membership category?', 'knowledge'],
  ['What is the refund policy?', 'knowledge'],
  ['What happens if I miss an installment?', 'knowledge'],
  ['How does auto-renew work?', 'knowledge'],
  ['How do I update my mailing address?', 'knowledge'],
  ['Where is my membership card?', 'knowledge'],
  ['How do I become a fellow?', 'knowledge'],
  ['Can I transfer my membership to a colleague?', 'knowledge'],
  ['How do continuing education credits work?', 'knowledge'],
  ['Can I vote in the board election?', 'knowledge'],
  ['Hello', 'greeting'],
];

const PERSONAS = ['M-10432', 'M-11873', 'M-10219', 'M-12650', 'M-20871'];

test('30-question set reaches the 80% self-service target across all five personas', (t) => {
  assert.equal(QUESTIONS.length, 30);
  const dbPath = tempDbPath();
  seed({ dbPath, log: () => {} });
  const db = openDb(dbPath);
  const articles = listArticles(db);
  const today = localDate(new Date());
  let selfServed = 0;
  let total = 0;
  const misses = [];
  for (const number of PERSONAS) {
    const memberId = db.prepare('SELECT id FROM members WHERE member_number = ?').get(number).id;
    const profile = getProfile(db, memberId, today);
    for (const [question, expected] of QUESTIONS) {
      const classification = classify(question, articles);
      const reply = respond(classification, profile);
      total += 1;
      if (reply.intent === expected && reply.resolved && !reply.offerReason) selfServed += 1;
      else misses.push(`${number}: "${question}" -> ${reply.intent}${reply.offerReason ? ` (offer: ${reply.offerReason})` : ''}`);
    }
  }
  db.close();
  const rate = selfServed / total;
  t.diagnostic(`Self-service rate: ${selfServed}/${total} = ${(rate * 100).toFixed(1)}% (target 80%)`);
  misses.forEach((m) => t.diagnostic(`miss: ${m}`));
  assert.ok(rate >= 0.8, `self-service rate ${(rate * 100).toFixed(1)}% is below 80%`);
});

test('every question maps to its expected topic (classification only)', () => {
  const dbPath = tempDbPath();
  seed({ dbPath, log: () => {} });
  const db = openDb(dbPath);
  const articles = listArticles(db);
  db.close();
  const wrong = QUESTIONS.filter(([q, expected]) => classify(q, articles).intent !== expected);
  assert.deepEqual(wrong, []);
});

test('overrides: human requests and billing disputes go straight to an offer', () => {
  for (const q of ['I want to talk to a person', 'speak to a human', 'contact support']) {
    assert.equal(classify(q, []).intent, 'human_request', q);
  }
  for (const q of ['I was charged twice', 'I want a refund for last month', 'I dispute this charge']) {
    assert.equal(classify(q, []).reason, 'billing_dispute', q);
  }
  assert.equal(classify('Can you book my flight to the conference?', []).intent, 'unknown');
});
