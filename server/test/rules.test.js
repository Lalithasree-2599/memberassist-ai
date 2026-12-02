// Internal service tests for membershipRules and responderService.
// Non-login scenarios (suspended, >90 days, reinstatement, must rejoin) are
// tested here with fixture records and a chosen "today"; never over HTTP.

const test = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../services/membershipRules');
const { buildProfile } = require('../services/memberService');
const { respond } = require('../services/responderService');
const { addDays, addMonths } = require('../lib/dates');

const TODAY = '2026-12-01';
const PRO = { code: 'professional', name: 'Professional', annual_dues_cents: 29500 };
const STUDENT = { code: 'student', name: 'Student', annual_dues_cents: 7500 };
const BENEFITS = [
  { title: 'Annual conference member rate', description: 'x', paused_in_grace: 1 },
  { title: 'Voting rights', description: 'x', paused_in_grace: 1 },
  { title: 'Continuing education library', description: 'x', paused_in_grace: 0 },
];

function member(overrides = {}) {
  return {
    member_number: 'M-99999', first_name: 'Test', last_name: 'Fixture', email: 'fixture.member@example.org',
    category_code: 'professional', stored_status: 'active', join_date: '2010-01-01', expiration_date: addDays(TODAY, 75),
    payment_plan: 'annual', balance_due_cents: 0, balance_due_date: null, auto_renew: 0, student_verified_until: null,
    ...overrides,
  };
}

const status = (expOffset, extra) => rules.workOutStatus(member({ expiration_date: addDays(TODAY, expOffset), ...extra }), TODAY);
const renewal = (m, cat = PRO) => rules.checkRenewal(m, cat, TODAY);

test('status boundaries follow PRD 13.2', () => {
  assert.equal(status(61), 'active');
  assert.equal(status(60), 'expiring_soon');
  assert.equal(status(0), 'expiring_soon');
  assert.equal(status(-1), 'grace_period');
  assert.equal(status(-30), 'grace_period');
  assert.equal(status(-31), 'lapsed');
});

test('suspended overrides every date', () => {
  for (const offset of [300, 30, -10, -500]) assert.equal(status(offset, { stored_status: 'suspended' }), 'suspended');
});

test('renewal window opens exactly 90 days before expiration', () => {
  const at90 = renewal(member({ expiration_date: addDays(TODAY, 90) }));
  assert.equal(at90.outcome, 'eligible');
  const at91 = renewal(member({ expiration_date: addDays(TODAY, 91) }));
  assert.equal(at91.outcome, 'not_yet_eligible');
  assert.deepEqual(at91.blocking_reasons, ['outside_window']);
  assert.equal(at91.window_opens_on, addDays(TODAY, 1));
});

test('30 days after expiration is grace (no fee); 31 days is reinstatement with a $25 fee', () => {
  const grace = renewal(member({ expiration_date: addDays(TODAY, -30) }));
  assert.equal(grace.outcome, 'eligible');
  assert.equal(grace.reinstatement_fee_cents, 0);
  const lapsed = renewal(member({ expiration_date: addDays(TODAY, -31) }));
  assert.equal(lapsed.outcome, 'eligible_with_reinstatement_fee');
  assert.equal(lapsed.reinstatement_fee_cents, 2500);
});

test('exactly 12 months after expiration can still reinstate; one day later must rejoin', () => {
  const exp12 = addMonths(TODAY, -12);
  assert.equal(renewal(member({ expiration_date: exp12 })).outcome, 'eligible_with_reinstatement_fee');
  const over = renewal(member({ expiration_date: addDays(exp12, -1) }));
  assert.equal(over.outcome, 'must_rejoin');
  assert.deepEqual(over.blocking_reasons, ['lapsed_over_12_months']);
  assert.equal(over.needs_staff, true);
});

test('outstanding balance blocks renewal without needing staff', () => {
  const r = renewal(member({ balance_due_cents: 2581, balance_due_date: addDays(TODAY, -40) }));
  assert.equal(r.outcome, 'blocked');
  assert.deepEqual(r.blocking_reasons, ['outstanding_balance']);
  assert.equal(r.needs_staff, false);
});

test('suspended blocks renewal and needs staff', () => {
  const r = renewal(member({ stored_status: 'suspended' }));
  assert.equal(r.outcome, 'blocked');
  assert.ok(r.blocking_reasons.includes('suspended'));
  assert.equal(r.needs_staff, true);
});

test('student verification must be valid through the new term start', () => {
  const base = { category_code: 'student', expiration_date: addDays(TODAY, 30) };
  const expired = renewal(member({ ...base, student_verified_until: addDays(TODAY, -10) }), STUDENT);
  assert.deepEqual(expired.blocking_reasons, ['student_verification_expired']);
  const valid = renewal(member({ ...base, student_verified_until: addDays(TODAY, 30) }), STUDENT);
  assert.equal(valid.outcome, 'eligible');
});

test('installments are rounded once, at the end (P2 1313, P3 10171, P4 2581)', () => {
  assert.equal(rules.installment(15000, 'monthly').cents, 1313);
  assert.equal(rules.installment(39500, 'quarterly').cents, 10171);
  assert.equal(rules.installment(29500, 'monthly').cents, 2581);
  assert.equal(rules.installment(29500, 'annual').cents, 29500);
});

test('benefits by status (13.5)', () => {
  const grace = rules.benefitsForStatus(BENEFITS, 'grace_period');
  assert.deepEqual(grace.map((b) => b.paused_reason), ['grace_period', 'grace_period', null]);
  for (const s of ['lapsed', 'suspended']) assert.ok(rules.benefitsForStatus(BENEFITS, s).every((b) => b.paused_reason === 'inactive_membership'));
  assert.ok(rules.benefitsForStatus(BENEFITS, 'expiring_soon').every((b) => b.active));
});

const replyFor = (m, intent, cat = PRO) => respond({ intent }, buildProfile(m, cat, BENEFITS, TODAY));

test('suspended status reply names the suspension and offers escalation', () => {
  const r = replyFor(member({ stored_status: 'suspended' }), 'status');
  assert.match(r.body, /suspended/);
  assert.equal(r.resolved, false);
  assert.equal(r.offerReason, 'suspended');
});

test('not-yet-eligible reply states the window-opening date', () => {
  const r = replyFor(member({ expiration_date: '2027-06-30' }), 'renewal_eligibility');
  assert.match(r.body, /April 1, 2027/);
  assert.equal(r.offerReason, null);
});

test('reinstatement reply states the $25.00 fee', () => {
  const r = replyFor(member({ expiration_date: addDays(TODAY, -100) }), 'renewal_eligibility');
  assert.match(r.body, /\$25\.00 reinstatement fee/);
  assert.equal(r.resolved, true);
});

test('must-rejoin reply offers escalation', () => {
  const r = replyFor(member({ expiration_date: addDays(TODAY, -500) }), 'renewal_eligibility');
  assert.match(r.body, /rejoin/);
  assert.equal(r.offerReason, 'lapsed_over_12_months');
});

// ---- Regression: status replies must agree with the renewal eligibility rules ----
// Bug: an expiring-soon Student with expired verification was told "You can renew now."
// Every status/expiration reply now takes its renewal sentence from profile.renewal.

const RENEW_CLAIM = /You can renew now|eligible to renew|You can still reinstate/;

function scenarios() {
  const list = [];
  for (const exp of [75, 80, 45, 20, 0, -10, -45, -400]) {
    for (const balance of [0, 4200]) {
      list.push({ label: `pro exp ${exp} bal ${balance}`, cat: PRO, m: member({ expiration_date: addDays(TODAY, exp), balance_due_cents: balance, balance_due_date: balance ? addDays(TODAY, -5) : null }) });
      for (const verified of [addDays(TODAY, -10), addDays(TODAY, 400)]) {
        list.push({ label: `student exp ${exp} bal ${balance} verified ${verified}`, cat: STUDENT, m: member({ category_code: 'student', expiration_date: addDays(TODAY, exp), student_verified_until: verified, balance_due_cents: balance, balance_due_date: balance ? addDays(TODAY, -5) : null }) });
      }
    }
  }
  list.push({ label: 'suspended', cat: PRO, m: member({ stored_status: 'suspended', expiration_date: addDays(TODAY, 20) }) });
  return list;
}

test('regression: no status or expiration reply claims renewal unless checkRenewal says eligible', () => {
  for (const { label, cat, m } of scenarios()) {
    const profile = buildProfile(m, cat, BENEFITS, TODAY);
    for (const intent of ['status', 'expiration']) {
      const body = respond({ intent }, profile).body;
      if (!profile.renewal.eligible) assert.doesNotMatch(body, RENEW_CLAIM, `${label} / ${intent}: ${body}`);
      if (profile.renewal.eligible && profile.status.code === 'expiring_soon') assert.match(body, /You can renew now\./, `${label} / ${intent}`);
      // Like the renewal reply, a status reply names the highest-priority blocker.
      // Active replies say nothing about renewing, so they're skipped.
      const PRIORITY = ['suspended', 'lapsed_over_12_months', 'student_verification_expired', 'outstanding_balance'];
      const top = PRIORITY.find((r) => profile.renewal.blocking_reasons.includes(r));
      if (top && profile.status.code !== 'active') {
        const expected = {
          student_verification_expired: /student verification expired/,
          outstanding_balance: /can't renew until your outstanding balance/,
          lapsed_over_12_months: /can't be renewed/,
          suspended: /suspended/,
        }[top];
        assert.match(body, expected, `${label} / ${intent} should mention ${top}: ${body}`);
      }
    }
  }
});

test('regression: expiring-soon Student with expired verification (Marcus Okafor scenario)', () => {
  const m = member({ category_code: 'student', expiration_date: addDays(TODAY, 30), student_verified_until: addDays(TODAY, -10) });
  const profile = buildProfile(m, STUDENT, BENEFITS, TODAY);
  assert.equal(profile.renewal.eligible, false);
  for (const intent of ['status', 'expiration']) {
    const r = respond({ intent }, profile);
    assert.match(r.body, /expiring soon/);
    assert.doesNotMatch(r.body, /You can renew now/);
    assert.match(r.body, /can't renew in the Student category yet because your student verification expired on November 21, 2026/);
  }
  const renewalReply = respond({ intent: 'renewal_eligibility' }, profile);
  assert.match(renewalReply.body, /can't renew you in the Student category/);
  assert.equal(renewalReply.offerReason, 'student_verification_expired');
});
