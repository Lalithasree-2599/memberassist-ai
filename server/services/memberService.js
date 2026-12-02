// Member lookup and the full membership profile (GET /me/membership).
// Every function takes the member ID from the verified token.

const rules = require('./membershipRules');
const knowledgeService = require('./knowledgeService');
const { daysBetween } = require('../lib/dates');

function getMember(db, memberId) {
  return db.prepare('SELECT * FROM members WHERE id = ?').get(memberId);
}

function getCategory(db, code) {
  return db.prepare('SELECT * FROM categories WHERE code = ?').get(code);
}

// Builds the profile exactly as the API contract shows it, for `today`.
function buildProfile(member, category, benefits, today) {
  const status = rules.workOutStatus(member, today);
  const plan = rules.installment(category.annual_dues_cents, member.payment_plan);
  return {
    as_of: today,
    member_number: member.member_number,
    first_name: member.first_name,
    last_name: member.last_name,
    name: `${member.first_name} ${member.last_name}`,
    email: member.email,
    category: { code: category.code, name: category.name, annual_dues_cents: category.annual_dues_cents },
    status: { code: status, label: rules.STATUS_LABELS[status] },
    join_date: member.join_date,
    expiration_date: member.expiration_date,
    days_until_expiration: daysBetween(today, member.expiration_date),
    payment_plan: {
      code: member.payment_plan,
      label: rules.PLAN_LABELS[member.payment_plan],
      installment_cents: plan.cents,
      installments_per_year: plan.perYear,
    },
    balance: rules.balanceInfo(member, today),
    auto_renew: member.auto_renew === 1,
    student_verified_until: member.student_verified_until,
    renewal: rules.checkRenewal(member, category, today),
    benefits: rules.benefitsForStatus(benefits, status),
  };
}

function getProfile(db, memberId, today) {
  const member = getMember(db, memberId);
  if (!member) return null;
  const category = getCategory(db, member.category_code);
  const benefits = knowledgeService.listBenefits(db, member.category_code);
  return buildProfile(member, category, benefits, today);
}

module.exports = { getMember, getCategory, buildProfile, getProfile };
