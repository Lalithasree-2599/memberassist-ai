// The single map from escalation reason codes to labels. The ticket
// summary's topic is this label.
const REASON_LABELS = {
  no_match: 'No confident match',
  human_requested: 'Member requested a human',
  billing_dispute: 'Billing dispute or refund',
  suspended: 'Membership suspended',
  student_verification_expired: 'Student verification expired',
  lapsed_over_12_months: 'Lapsed over 12 months',
};

function reasonObject(code) {
  return { code, label: REASON_LABELS[code] };
}

module.exports = { REASON_LABELS, reasonObject };
