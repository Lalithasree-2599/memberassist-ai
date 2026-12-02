// Conversations and messages. Every query is filtered by the member ID that
// came from the verified token, so another member's conversation simply
// isn't found.

const { transaction } = require('../db/connection');
const { newId, isValidId } = require('../lib/ids');
const { isoTimestamp, localDate } = require('../lib/dates');
const { notFound, validationFailed, AppError } = require('../lib/errors');
const { reasonObject } = require('../lib/reasons');
const memberService = require('./memberService');
const knowledgeService = require('./knowledgeService');
const intentService = require('./intentService');
const responderService = require('./responderService');
const { getEscalation, toStatus } = require('./escalationStatus');

const TITLE_LENGTH = 80;

// Returns the member's conversation, or throws the standard 404 for a
// malformed ID, a missing ID or another member's conversation alike.
function requireOwnedConversation(db, memberId, conversationId) {
  if (!isValidId(conversationId)) throw notFound();
  const row = db.prepare('SELECT * FROM conversations WHERE id = ? AND member_id = ?').get(conversationId, memberId);
  if (!row) throw notFound();
  return row;
}

function toMessage(row) {
  const assistant = row.role === 'assistant';
  return {
    id: row.id,
    role: row.role,
    body: row.body,
    created_at: row.created_at,
    intent: assistant ? row.intent : null,
    resolved: assistant ? row.resolved === 1 : null,
    escalation_offer: row.escalation_offer_state
      ? { state: row.escalation_offer_state, reason: reasonObject(row.escalation_reason) }
      : null,
  };
}

function toConversation(row) {
  return { id: row.id, title: row.title, channel: row.channel, created_at: row.created_at, updated_at: row.updated_at };
}

function makeTitle(body) {
  return body.length > TITLE_LENGTH ? `${body.slice(0, TITLE_LENGTH - 1)}…` : body;
}

function listConversations(db, memberId) {
  const rows = db.prepare(`
    SELECT c.*, (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count,
      e.state AS escalation_state, e.jira_issue_key
    FROM conversations c LEFT JOIN escalations e ON e.conversation_id = c.id
    WHERE c.member_id = ? AND EXISTS (SELECT 1 FROM messages m WHERE m.conversation_id = c.id)
    ORDER BY c.updated_at DESC, c.rowid DESC`).all(memberId);
  return rows.map((r) => ({
    ...toConversation(r),
    message_count: r.message_count,
    escalation: r.escalation_state
      ? { state: r.escalation_state, jira_issue_key: r.escalation_state === 'created' ? r.jira_issue_key : null }
      : null,
  }));
}

// A member has at most one empty conversation; reuse it if it exists.
function createOrReuse(ctx, memberId) {
  return transaction(ctx.db, () => {
    const empty = ctx.db.prepare(`SELECT * FROM conversations c WHERE c.member_id = ?
      AND NOT EXISTS (SELECT 1 FROM messages m WHERE m.conversation_id = c.id)
      ORDER BY c.created_at DESC LIMIT 1`).get(memberId);
    if (empty) return { conversation: toConversation(empty), reused: true };
    const nowIso = isoTimestamp(ctx.now());
    const id = newId();
    ctx.db.prepare('INSERT INTO conversations (id, member_id, title, channel, created_at, updated_at) VALUES (?, ?, NULL, ?, ?, ?)')
      .run(id, memberId, 'web', nowIso, nowIso);
    return { conversation: toConversation({ id, title: null, channel: 'web', created_at: nowIso, updated_at: nowIso }), reused: false };
  });
}

function listMessages(db, conversationId) {
  return db.prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY id').all(conversationId).map(toMessage);
}

function getDetail(ctx, memberId, conversationId) {
  const conv = requireOwnedConversation(ctx.db, memberId, conversationId);
  return {
    conversation: toConversation(conv),
    messages: listMessages(ctx.db, conv.id),
    escalation: toStatus(getEscalation(ctx.db, conv.id), ctx.now()),
  };
}

function insertMessage(db, m) {
  const result = db.prepare(`INSERT INTO messages (conversation_id, role, body, intent, resolved,
    escalation_offer_state, escalation_reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(m.conversation_id, m.role, m.body, m.intent ?? null, m.resolved ?? null,
      m.escalation_offer_state ?? null, m.escalation_reason ?? null, m.created_at);
  return db.prepare('SELECT * FROM messages WHERE id = ?').get(Number(result.lastInsertRowid));
}

function validateBody(body) {
  const text = typeof body === 'string' ? body.trim() : '';
  if (!text || text.length > 1000) {
    throw validationFailed('Messages must be between 1 and 1,000 characters.', { body: typeof body === 'string' ? 'length' : 'required' });
  }
  return text;
}

// Works out the assistant's reply, applying the contract's offer rules.
function buildReply(ctx, memberId, conversationId, text) {
  const profile = memberService.getProfile(ctx.db, memberId, localDate(ctx.now()));
  const classification = intentService.classify(text, knowledgeService.listArticles(ctx.db));
  const reply = responderService.respond(classification, profile);
  const escalation = getEscalation(ctx.db, conversationId);
  const active = escalation && ['created', 'in_progress', 'uncertain'].includes(escalation.state);
  if (active && !reply.resolved) {
    const body = escalation.state === 'created'
      ? `This conversation is already with the support team (ticket ${escalation.jira_issue_key}).`
      : 'This conversation is already being sent to the support team.';
    return { intent: 'already_escalated', body, resolved: false, offerReason: null };
  }
  return reply;
}

function addMemberMessage(ctx, memberId, conversationId, rawBody) {
  const conv = requireOwnedConversation(ctx.db, memberId, conversationId);
  const text = validateBody(rawBody);
  return transaction(ctx.db, () => {
    const nowIso = isoTimestamp(ctx.now());
    // Rule 1: only the newest assistant message may carry an open offer.
    ctx.db.prepare(`UPDATE messages SET escalation_offer_state = 'expired'
      WHERE conversation_id = ? AND escalation_offer_state = 'open'`).run(conv.id);
    const memberMsg = insertMessage(ctx.db, { conversation_id: conv.id, role: 'member', body: text, created_at: nowIso });
    const reply = buildReply(ctx, memberId, conv.id, text);
    const assistantMsg = insertMessage(ctx.db, {
      conversation_id: conv.id,
      role: 'assistant',
      body: reply.body,
      intent: reply.intent,
      resolved: reply.resolved ? 1 : 0,
      escalation_offer_state: reply.offerReason ? 'open' : null,
      escalation_reason: reply.offerReason,
      created_at: nowIso,
    });
    const title = conv.title || makeTitle(text);
    ctx.db.prepare('UPDATE conversations SET title = ?, updated_at = ? WHERE id = ?').run(title, nowIso, conv.id);
    return {
      member_message: toMessage(memberMsg),
      assistant_message: toMessage(assistantMsg),
      conversation: { id: conv.id, title, updated_at: nowIso },
    };
  });
}

const ACKNOWLEDGEMENT = 'No problem. Ask me anything else.';

function declineOffer(ctx, memberId, conversationId, messageId) {
  const conv = requireOwnedConversation(ctx.db, memberId, conversationId);
  if (!Number.isInteger(messageId)) {
    throw validationFailed('Please choose an offer to decline.', { message_id: messageId === undefined ? 'required' : 'integer' });
  }
  return transaction(ctx.db, () => {
    const msg = ctx.db.prepare('SELECT * FROM messages WHERE id = ? AND conversation_id = ?').get(messageId, conv.id);
    if (!msg) throw notFound('Not found.');
    if (msg.escalation_offer_state === 'declined') return { declined_message_id: msg.id, acknowledgement_message: null };
    if (msg.escalation_offer_state !== 'open') throw new AppError(409, 'offer_not_open', 'This offer is no longer available.');
    const nowIso = isoTimestamp(ctx.now());
    ctx.db.prepare(`UPDATE messages SET escalation_offer_state = 'declined' WHERE id = ?`).run(msg.id);
    const ack = insertMessage(ctx.db, {
      conversation_id: conv.id, role: 'assistant', body: ACKNOWLEDGEMENT, intent: 'decline_ack', resolved: 1, created_at: nowIso,
    });
    ctx.db.prepare('UPDATE conversations SET updated_at = ? WHERE id = ?').run(nowIso, conv.id);
    return { declined_message_id: msg.id, acknowledgement_message: toMessage(ack) };
  });
}

module.exports = {
  requireOwnedConversation, toMessage, listConversations, createOrReuse, getDetail, addMemberMessage, declineOffer,
};
