// Turns a classified message plus the member's profile into a reply.
// Returns { body, intent, resolved, offerReason } where offerReason is null
// (no escalation offer) or one of the escalation reason codes.
// All facts come from the profile worked out by membershipRules.

const { formatCents, formatDate } = require('../lib/format');

const OFFER_QUESTION = 'Would you like me to pass this to them?';

function resolved(intent, body) {
  return { intent, body, resolved: true, offerReason: null };
}

function unresolved(intent, body, offerReason) {
  return { intent, body, resolved: false, offerReason };
}

function planSentence(p) {
  const plan = p.payment_plan;
  const dues = formatCents(p.category.annual_dues_cents);
  if (plan.code === 'monthly') {
    return `You're on the monthly plan: ${formatCents(plan.installment_cents)} per month (${p.category.name} dues of ${dues} a year, divided by 12, plus a 5% installment fee).`;
  }
  if (plan.code === 'quarterly') {
    return `You're on the quarterly plan: ${formatCents(plan.installment_cents)} per quarter (${p.category.name} dues of ${dues} a year, divided by 4, plus a 3% installment fee).`;
  }
  return `Your ${p.category.name} dues are ${dues} a year, on the annual plan.`;
}

function balanceSentence(p) {
  const b = p.balance;
  if (b.due_cents === 0) return 'Your outstanding balance is $0.00.';
  if (b.overdue) {
    return `You have an overdue balance of ${formatCents(b.due_cents)}, which was due on ${formatDate(b.due_date)}. Payment can't be made in the app, so please contact the membership office to pay.`;
  }
  return `You have a balance of ${formatCents(b.due_cents)} due on ${formatDate(b.due_date)}. Payment can't be made in the app.`;
}

// What a status reply may say about renewing. It reads ONLY profile.renewal,
// the result of membershipRules.checkRenewal, so a status reply can never
// contradict the renewal reply. Returns '' when there's nothing to add.
function renewalNote(p) {
  const r = p.renewal;
  const reasons = r.blocking_reasons;
  if (reasons.includes('suspended')) return '';  // the suspended reply already says what to do
  if (reasons.includes('lapsed_over_12_months')) {
    return "It expired more than 12 months ago, so it can't be renewed; you would need to rejoin as a new member.";
  }
  if (reasons.includes('student_verification_expired')) {
    return `You can't renew in the Student category yet because your student verification expired on ${formatDate(p.student_verified_until)}. Ask me "Can I renew now?" to see your options.`;
  }
  if (reasons.includes('outstanding_balance')) {
    return `You can't renew until your outstanding balance of ${formatCents(p.balance.due_cents)} is cleared.`;
  }
  if (r.outcome === 'not_yet_eligible') return `Your renewal window opens on ${formatDate(r.window_opens_on)}.`;
  if (r.eligible) return 'You can renew now.';
  return '';
}

function withNote(sentence, note) {
  return note ? `${sentence} ${note}` : sentence;
}

function statusReply(p, intent) {
  const cat = p.category.name;
  const exp = formatDate(p.expiration_date);
  const days = p.days_until_expiration;
  const note = renewalNote(p);
  switch (p.status.code) {
    case 'suspended':
      return unresolved(intent, `Your ${cat} membership is suspended, so your benefits are inactive. The membership team can help resolve a suspension. ${OFFER_QUESTION}`, 'suspended');
    case 'active':
      return resolved(intent, `Your ${cat} membership is Active. It runs until ${exp} (${days} days from today).`);
    case 'expiring_soon':
      return resolved(intent, withNote(days === 0
        ? `Your ${cat} membership is expiring soon: it expires today, ${exp}.`
        : `Your ${cat} membership is expiring soon: it expires on ${exp}, in ${days} day${days === 1 ? '' : 's'}.`, note));
    case 'grace_period':
      // "Eligible" adds nothing here: the grace sentence already explains renewing.
      return resolved(intent, withNote(`Your ${cat} membership is in the grace period. It expired on ${exp}. You're still a member and keep most benefits, but voting rights and member event rates are paused until you renew. The grace period ends 30 days after expiration.`, p.renewal.eligible ? '' : note));
    default:
      return resolved(intent, withNote(`Your ${cat} membership is lapsed. It expired on ${exp}, and your member benefits are inactive.`, p.renewal.eligible
        ? `You can still reinstate your membership; a ${formatCents(p.renewal.reinstatement_fee_cents)} reinstatement fee applies.`
        : note));
  }
}

function renewalReply(p) {
  const r = p.renewal;
  const intent = 'renewal_eligibility';
  const cat = p.category.name;
  const dues = formatCents(r.renewal_dues_cents);
  const planNote = p.payment_plan.code === 'annual' ? ''
    : ` On your ${p.payment_plan.code} plan that's ${formatCents(p.payment_plan.installment_cents)} per ${p.payment_plan.code === 'monthly' ? 'month' : 'quarter'}.`;
  const reasons = r.blocking_reasons;

  if (reasons.includes('suspended')) {
    return unresolved(intent, `I can't renew your membership because it's suspended. The membership team can help resolve the suspension. ${OFFER_QUESTION}`, 'suspended');
  }
  if (reasons.includes('lapsed_over_12_months')) {
    return unresolved(intent, `Your membership expired on ${formatDate(p.expiration_date)}, more than 12 months ago, so it can't be renewed. You would need to rejoin as a new member. The membership team can help you rejoin. ${OFFER_QUESTION}`, 'lapsed_over_12_months');
  }
  if (reasons.includes('student_verification_expired')) {
    return unresolved(intent, `I can't renew you in the Student category because your student verification expired on ${formatDate(p.student_verified_until)}. The membership team can help you re-verify or move to another category. ${OFFER_QUESTION}`, 'student_verification_expired');
  }
  if (reasons.includes('outstanding_balance')) {
    return resolved(intent, `You can't renew until your outstanding balance of ${formatCents(p.balance.due_cents)} is cleared. Payment isn't available in the app, so please contact the membership office to pay it first.`);
  }
  if (r.outcome === 'not_yet_eligible') {
    return resolved(intent, `Your renewal window isn't open yet. It opens on ${formatDate(r.window_opens_on)}, 90 days before your membership expires on ${formatDate(p.expiration_date)}.`);
  }
  if (r.outcome === 'eligible_with_reinstatement_fee') {
    return resolved(intent, `Yes, you can still renew your ${cat} membership. Because it expired more than 30 days ago, renewing counts as reinstatement, so a ${formatCents(r.reinstatement_fee_cents)} reinstatement fee applies on top of your renewal dues of ${dues}.${planNote}`);
  }
  const grace = p.status.code === 'grace_period' ? " You're in the grace period, so there's no reinstatement fee." : '';
  return resolved(intent, `Yes, you're eligible to renew your ${cat} membership. Your renewal dues are ${dues} a year.${planNote}${grace}`);
}

function benefitsReply(p) {
  const list = (items, mark) => items.map((b) => `- ${b.title}${mark && mark(b) ? ' (paused until you renew)' : ''}`).join('\n');
  const cat = p.category.name;
  if (p.status.code === 'lapsed' || p.status.code === 'suspended') {
    return resolved('benefits', `Your benefits are inactive until you reinstate your membership. Your ${cat} membership includes:\n${list(p.benefits)}`);
  }
  if (p.status.code === 'grace_period') {
    return resolved('benefits', `Your ${cat} benefits are below. Because you're in the grace period, voting rights and member event rates are paused until you renew.\n${list(p.benefits, (b) => b.paused_reason === 'grace_period')}`);
  }
  return resolved('benefits', `Your ${cat} membership includes:\n${list(p.benefits)}`);
}

// classification comes from intentService.classify.
function respond(classification, profile) {
  const p = profile;
  switch (classification.intent) {
    case 'human_request':
      return unresolved('human_request', `I can pass this to the membership support team. ${OFFER_QUESTION}`, 'human_requested');
    case 'status':
    case 'expiration':
      return statusReply(p, classification.intent);
    case 'renewal_eligibility':
      return renewalReply(p);
    case 'dues':
      if (classification.reason === 'billing_dispute') {
        return unresolved('dues', `I'm sorry about that. Billing disputes and refunds are handled by the membership team. ${OFFER_QUESTION}`, 'billing_dispute');
      }
      return resolved('dues', `${planSentence(p)} ${balanceSentence(p)}`);
    case 'benefits':
      return benefitsReply(p);
    case 'knowledge':
      return resolved('knowledge', classification.article.answer);
    case 'greeting':
      return resolved('greeting', `Hi ${p.first_name}! I can help with your membership status, expiration date, renewal, dues and benefits, as well as general policy questions. What would you like to know?`);
    default:
      return unresolved('unknown', `I'm not able to answer that one. The membership team can help with questions like this. ${OFFER_QUESTION}`, 'no_match');
  }
}

module.exports = { respond };
