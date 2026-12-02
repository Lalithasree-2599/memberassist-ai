// escalationService.buildPayload lives here: the ONE source of the preview,
// the Jira ticket summary and description, and preview_version.

const crypto = require('node:crypto');
const { localDate } = require('../lib/dates');
const { formatCents, formatDate, formatTicketTime } = require('../lib/format');
const { reasonObject } = require('../lib/reasons');
const memberService = require('./memberService');

const DISCLOSURE = "This information will be shared with the association's support team in Jira.";
const MAX_MESSAGES = 10;

// JSON with keys sorted at every level and no whitespace.
function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function describe(member, question, reason, messages, marker) {
  const lines = [
    `Member: ${member.name}`,
    `Member number: ${member.member_number}`,
    `Email: ${member.email}`,
    `Category: ${member.category}`,
    `Status: ${member.status}`,
    `Expiration date: ${member.expiration_date}`,
    `Payment plan: ${member.payment_plan}`,
    `Outstanding balance: ${member.balance_due}`,
    '',
    `Question: ${question}`,
    `Escalation reason: ${reason.label}`,
    '',
    `Conversation (most recent ${messages.length} message${messages.length === 1 ? '' : 's'}):`,
    ...messages.map((m) => `[${formatTicketTime(m.created_at)}] ${m.role === 'member' ? 'Member' : 'MemberAssist'}: ${m.body}`),
    '',
    `Reference: ${marker}`,
  ];
  return lines.join('\n');
}

// `trigger` is { triggerMessageId, reasonCode }. `now` is a Date.
function buildPayload(db, memberId, conversationId, trigger, now) {
  const profile = memberService.getProfile(db, memberId, localDate(now));
  const raw = memberService.getMember(db, memberId);
  const marker = `MA-${conversationId}`;
  const reason = reasonObject(trigger.reasonCode);
  const triggerMsg = db.prepare('SELECT body FROM messages WHERE id = ? AND conversation_id = ?')
    .get(trigger.triggerMessageId, conversationId);
  const question = triggerMsg ? triggerMsg.body : '';
  const messages = db.prepare(`SELECT id, role, body, created_at FROM messages WHERE conversation_id = ?
    ORDER BY id DESC LIMIT ${MAX_MESSAGES}`).all(conversationId).reverse()
    .map((m) => ({ id: m.id, role: m.role, body: m.body, created_at: m.created_at }));

  const member = {
    name: profile.name,
    member_number: profile.member_number,
    email: profile.email,
    category: profile.category.name,
    status: profile.status.label,
    expiration_date: formatDate(profile.expiration_date),
    payment_plan: profile.payment_plan.label,
    balance_due: formatCents(profile.balance.due_cents),
  };
  const ticketSummary = `[MemberAssist] ${member.name} — ${reason.label} [${marker}]`;
  const ticketDescription = describe(member, question, reason, messages, marker);

  const versionInput = {
    member: {
      member_number: raw.member_number,
      first_name: raw.first_name,
      last_name: raw.last_name,
      email: raw.email,
      category_code: raw.category_code,
      status_code: profile.status.code,
      expiration_date: raw.expiration_date,
      payment_plan: raw.payment_plan,
      balance_due_cents: raw.balance_due_cents,
      balance_due_date: raw.balance_due_date,
    },
    trigger_message_id: trigger.triggerMessageId,
    reason_code: reason.code,
    messages: messages.map((m) => ({ id: m.id, body: m.body })),
    ticket_summary: ticketSummary,
    ticket_description: ticketDescription,
  };
  const previewVersion = `sha256:${crypto.createHash('sha256').update(canonicalJson(versionInput)).digest('hex')}`;

  return {
    preview_version: previewVersion,
    conversation_marker: marker,
    reason,
    trigger_message_id: trigger.triggerMessageId,
    member,
    question,
    messages,
    disclosure: DISCLOSURE,
    ticket_summary: ticketSummary,
    ticket_description: ticketDescription,
  };
}

module.exports = { buildPayload, canonicalJson, DISCLOSURE };
