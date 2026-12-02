// The membership business rules from PRD section 13, as pure functions.
// Every function takes "today" ("YYYY-MM-DD") as an input, so any scenario
// can be tested for any date. They return codes, not sentences.

const { addDays, addMonths, daysBetween } = require('../lib/dates');

const REINSTATEMENT_FEE_CENTS = 2500;
const RENEWAL_WINDOW_DAYS = 90;
const EXPIRING_SOON_DAYS = 60;
const GRACE_DAYS = 30;

const STATUS_LABELS = {
  active: 'Active',
  expiring_soon: 'Expiring soon',
  grace_period: 'Grace period',
  lapsed: 'Lapsed',
  suspended: 'Suspended',
};

const PLAN_LABELS = { annual: 'Annual', quarterly: 'Quarterly', monthly: 'Monthly' };

// 13.2 Membership status. Suspended overrides everything.
function workOutStatus(member, today) {
  if (member.stored_status === 'suspended') return 'suspended';
  const daysLeft = daysBetween(today, member.expiration_date);
  if (daysLeft > EXPIRING_SOON_DAYS) return 'active';
  if (daysLeft >= 0) return 'expiring_soon';
  if (daysLeft >= -GRACE_DAYS) return 'grace_period';
  return 'lapsed';
}

// 13.4 Payment plans: worked out in cents and rounded once, at the end.
function installment(annualDuesCents, plan) {
  if (plan === 'quarterly') return { cents: Math.round((annualDuesCents * 103) / 400), perYear: 4 };
  if (plan === 'monthly') return { cents: Math.round((annualDuesCents * 105) / 1200), perYear: 12 };
  return { cents: annualDuesCents, perYear: 1 };
}

function isLapsedOver12Months(member, today) {
  return today > addMonths(member.expiration_date, 12);
}

// Student verification must be valid through the new term's start: the
// expiration date, or today if the membership has already expired.
function isStudentVerificationExpired(member, today) {
  if (member.category_code !== 'student') return false;
  const termStart = member.expiration_date > today ? member.expiration_date : today;
  return !member.student_verified_until || member.student_verified_until < termStart;
}

// 13.3 Renewal eligibility. Returns every blocking reason, in a fixed order.
function checkRenewal(member, category, today) {
  const status = workOutStatus(member, today);
  const daysLeft = daysBetween(today, member.expiration_date);
  const reasons = [];
  if (status === 'suspended') reasons.push('suspended');
  if (member.balance_due_cents > 0) reasons.push('outstanding_balance');
  if (daysLeft > RENEWAL_WINDOW_DAYS) reasons.push('outside_window');
  if (isLapsedOver12Months(member, today)) reasons.push('lapsed_over_12_months');
  if (isStudentVerificationExpired(member, today)) reasons.push('student_verification_expired');

  const reinstatement = reasons.length === 0 && daysLeft < -GRACE_DAYS;
  let outcome;
  if (reasons.length === 0) outcome = reinstatement ? 'eligible_with_reinstatement_fee' : 'eligible';
  else if (reasons.length === 1 && reasons[0] === 'outside_window') outcome = 'not_yet_eligible';
  else if (reasons.includes('lapsed_over_12_months') && !reasons.includes('suspended')) outcome = 'must_rejoin';
  else outcome = 'blocked';

  return {
    outcome,
    eligible: reasons.length === 0,
    blocking_reasons: reasons,
    window_opens_on: addDays(member.expiration_date, -RENEWAL_WINDOW_DAYS),
    renewal_dues_cents: category.annual_dues_cents,
    reinstatement_fee_cents: reinstatement ? REINSTATEMENT_FEE_CENTS : 0,
    needs_staff: reasons.some((r) => ['suspended', 'student_verification_expired', 'lapsed_over_12_months'].includes(r)),
  };
}

// 13.5 Benefits by status.
function benefitsForStatus(benefits, status) {
  return benefits.map((b) => {
    let pausedReason = null;
    if (status === 'lapsed' || status === 'suspended') pausedReason = 'inactive_membership';
    else if (status === 'grace_period' && b.paused_in_grace) pausedReason = 'grace_period';
    return { title: b.title, description: b.description, active: pausedReason === null, paused_reason: pausedReason };
  });
}

function balanceInfo(member, today) {
  const due = member.balance_due_cents;
  return {
    due_cents: due,
    due_date: due > 0 ? member.balance_due_date : null,
    overdue: due > 0 && !!member.balance_due_date && member.balance_due_date < today,
  };
}

module.exports = {
  STATUS_LABELS,
  PLAN_LABELS,
  REINSTATEMENT_FEE_CENTS,
  workOutStatus,
  installment,
  checkRenewal,
  benefitsForStatus,
  balanceInfo,
  isLapsedOver12Months,
  isStudentVerificationExpired,
};
