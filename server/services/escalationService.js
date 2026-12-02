// Escalation: preview, confirm (claim -> Jira call -> finalize) and reconcile.
// The duplicate-ticket guarantee lives here. Rules that must never break:
//  - Jira's create endpoint is called only after a successful claim on a row
//    that was absent or `failed`. Never for `in_progress`, `uncertain` or `created`.
//  - A search can only move `uncertain` to `created`. Empty or failed
//    searches change nothing except the audit trail and last_reconciled_at.
//  - Only the operator script moves `uncertain` to `failed`.
//  - A ticket key returned by Jira is always kept, even when it arrives late.
//  - No transaction is ever held open across a Jira call.

const { transaction } = require('../db/connection');
const { isoTimestamp } = require('../lib/dates');
const { AppError, validationFailed } = require('../lib/errors');
const log = require('../lib/logger');
const { requireOwnedConversation } = require('./conversationService');
const { buildPayload } = require('./escalationPayload');
const { INDEX_WAIT_MS, SEARCH_THROTTLE_MS, getEscalation, toStatus, addEvent } = require('./escalationStatus');

const MESSAGES = {
  not_offered: "There's nothing to escalate right now.",
  exists: 'This conversation is already with the support team.',
  pending: "We're already sending this to the support team.",
  outdated: 'This conversation changed. Please review the details again.',
  not_configured: "Escalation isn't set up yet, so we couldn't create a ticket. Please contact the membership office directly.",
  unavailable: "We couldn't reach the support system. Please try again in a moment.",
};

// The open offer on the newest assistant message, and the member message that led to it.
function openOfferTrigger(db, conversationId) {
  const newest = db.prepare(`SELECT * FROM messages WHERE conversation_id = ? AND role = 'assistant'
    ORDER BY id DESC LIMIT 1`).get(conversationId);
  if (!newest || newest.escalation_offer_state !== 'open') return null;
  const memberMsg = db.prepare(`SELECT id FROM messages WHERE conversation_id = ? AND role = 'member' AND id < ?
    ORDER BY id DESC LIMIT 1`).get(conversationId, newest.id);
  if (!memberMsg) return null;
  return { triggerMessageId: memberMsg.id, reasonCode: newest.escalation_reason };
}

function rowTrigger(row) {
  return { triggerMessageId: row.trigger_message_id, reasonCode: row.reason };
}

function logState(conversationId, from, to, extra) {
  log.info('escalation.state', { conversation_id: conversationId, from: from || 'none', to, ...extra });
}

function preview(ctx, memberId, conversationId) {
  const conv = requireOwnedConversation(ctx.db, memberId, conversationId);
  const row = getEscalation(ctx.db, conv.id);
  const now = ctx.now();
  if (row && row.state === 'created') {
    throw new AppError(409, 'escalation_exists', MESSAGES.exists, { escalation: toStatus(row, now) });
  }
  if (row && (row.state === 'in_progress' || row.state === 'uncertain')) {
    throw new AppError(409, 'escalation_pending', MESSAGES.pending, { escalation: toStatus(row, now) });
  }
  const trigger = row ? rowTrigger(row) : openOfferTrigger(ctx.db, conv.id);
  if (!trigger) throw new AppError(409, 'escalation_not_offered', MESSAGES.not_offered);
  return buildPayload(ctx.db, memberId, conv.id, trigger, now);
}

function getStatus(ctx, memberId, conversationId) {
  const conv = requireOwnedConversation(ctx.db, memberId, conversationId);
  return { escalation: toStatus(getEscalation(ctx.db, conv.id), ctx.now()) };
}

// Moves a stale in_progress row (claimed 2+ minutes ago) to uncertain.
function markStaleUncertain(db, row, nowIso) {
  const changed = db.prepare(`UPDATE escalations SET state = 'uncertain', last_error_detail = 'stale_in_progress', updated_at = ?
    WHERE id = ? AND state = 'in_progress' AND attempt_started_at = ?`).run(nowIso, row.id, row.attempt_started_at);
  if (changed.changes === 1) {
    addEvent(db, row.id, 'uncertain', { cause: 'stale_in_progress', attempt_count: row.attempt_count }, nowIso);
    logState(row.conversation_id, 'in_progress', 'uncertain', { cause: 'stale_in_progress' });
  }
}

// Step 2 of the confirm processing order: one IMMEDIATE transaction.
// Returns either { response } (finished, no Jira call) or { claim }.
function claimStep(ctx, memberId, conversationId, previewVersion) {
  return transaction(ctx.db, () => {
    const db = ctx.db;
    const now = ctx.now();
    const nowIso = isoTimestamp(now);
    let row = getEscalation(db, conversationId);
    const respond = (httpStatus, r) => ({ response: { httpStatus, body: { escalation: toStatus(r, now), replayed: httpStatus === 200 } } });

    if (row && row.state === 'created') return respond(200, row);
    if (row && row.state === 'in_progress') {
      if (now.getTime() - Date.parse(row.attempt_started_at) < INDEX_WAIT_MS) return respond(202, row);
      markStaleUncertain(db, row, nowIso);
      return respond(202, getEscalation(db, conversationId));
    }
    if (row && row.state === 'uncertain') return respond(202, row);

    // No row, or failed.
    const trigger = row ? rowTrigger(row) : openOfferTrigger(db, conversationId);
    if (!trigger) throw new AppError(409, 'escalation_not_offered', MESSAGES.not_offered);
    const payload = buildPayload(db, memberId, conversationId, trigger, now);
    if (payload.preview_version !== previewVersion) {
      throw new AppError(409, 'preview_outdated', MESSAGES.outdated, { preview: payload });
    }

    if (!ctx.config.jira.configured) {
      if (row) {
        db.prepare(`UPDATE escalations SET state = 'failed', last_error_code = 'jira_not_configured',
          last_error_detail = 'Jira settings are missing', attempt_started_at = ?, resolved_by = NULL, updated_at = ?
          WHERE id = ?`).run(nowIso, nowIso, row.id);
      } else {
        db.prepare(`INSERT INTO escalations (conversation_id, member_id, state, reason, trigger_message_id,
          attempt_started_at, attempt_count, last_error_code, last_error_detail, created_at, updated_at)
          VALUES (?, ?, 'failed', ?, ?, ?, 0, 'jira_not_configured', 'Jira settings are missing', ?, ?)`)
          .run(conversationId, memberId, trigger.reasonCode, trigger.triggerMessageId, nowIso, nowIso, nowIso);
      }
      const updated = getEscalation(db, conversationId);
      addEvent(db, updated.id, 'not_configured', { attempt_count: updated.attempt_count }, nowIso);
      logState(conversationId, row?.state, 'failed', { code: 'jira_not_configured' });
      return { response: { httpStatus: 503, body: { error: 'escalation_not_configured', message: MESSAGES.not_configured, details: { escalation: toStatus(updated, now) } } } };
    }

    // The claim. Only this request will call Jira for this attempt.
    if (row) {
      db.prepare(`UPDATE escalations SET state = 'in_progress', attempt_started_at = ?, attempt_count = attempt_count + 1,
        last_error_code = NULL, last_error_detail = NULL, last_reconciled_at = NULL, resolved_by = NULL, updated_at = ?
        WHERE id = ? AND state = 'failed'`).run(nowIso, nowIso, row.id);
    } else {
      db.prepare(`INSERT INTO escalations (conversation_id, member_id, state, reason, trigger_message_id,
        attempt_started_at, attempt_count, created_at, updated_at) VALUES (?, ?, 'in_progress', ?, ?, ?, 1, ?, ?)`)
        .run(conversationId, memberId, trigger.reasonCode, trigger.triggerMessageId, nowIso, nowIso, nowIso);
    }
    db.prepare(`UPDATE messages SET escalation_offer_state = 'accepted' WHERE conversation_id = ? AND escalation_offer_state = 'open'`)
      .run(conversationId);
    const claimed = getEscalation(db, conversationId);
    addEvent(db, claimed.id, 'claimed', { attempt_count: claimed.attempt_count }, nowIso);
    logState(conversationId, row?.state, 'in_progress', { attempt_count: claimed.attempt_count });
    return { claim: { startedAt: claimed.attempt_started_at, attemptCount: claimed.attempt_count, payload } };
  });
}

// Step 4: record the Jira result, but only for this attempt.
function finalizeStep(ctx, conversationId, claim, result) {
  return transaction(ctx.db, () => {
    const db = ctx.db;
    const nowIso = isoTimestamp(ctx.now());
    const row = getEscalation(db, conversationId);
    const sameAttempt = row && row.attempt_started_at === claim.startedAt && row.attempt_count === claim.attemptCount;

    if (result.outcome === 'success') {
      if (sameAttempt && (row.state === 'in_progress' || row.state === 'uncertain')) {
        const late = row.state === 'uncertain';
        db.prepare(`UPDATE escalations SET state = 'created', jira_issue_key = ?, resolved_by = 'system',
          last_error_code = NULL, last_error_detail = NULL, updated_at = ? WHERE id = ?`).run(result.key, nowIso, row.id);
        addEvent(db, row.id, late ? 'late_success' : 'created', { jira_issue_key: result.key, attempt_count: row.attempt_count }, nowIso);
        logState(conversationId, row.state, 'created', { jira_issue_key: result.key, late });
      } else if (row && row.jira_issue_key !== result.key) {
        // Keep the returned key in the audit trail so staff can merge duplicates.
        addEvent(db, row.id, 'late_success', { jira_issue_key: result.key, applied: false, kept_key: row.jira_issue_key, state: row.state }, nowIso);
        log.warn('escalation.extra_ticket', { conversation_id: conversationId, jira_issue_key: result.key });
      }
    } else if (sameAttempt && row.state === 'in_progress') {
      // A late definite failure never overrides uncertain (checked by state = 'in_progress').
      const to = result.outcome === 'failed' ? 'failed' : 'uncertain';
      db.prepare(`UPDATE escalations SET state = ?, last_error_code = ?, last_error_detail = ?, updated_at = ? WHERE id = ?`)
        .run(to, to === 'failed' ? result.code : null, result.detail || null, nowIso, row.id);
      addEvent(db, row.id, to, { code: result.code || null, detail: result.detail || null, attempt_count: row.attempt_count }, nowIso);
      logState(conversationId, 'in_progress', to, { code: result.code || result.detail });
    }
    return getEscalation(db, conversationId);
  });
}

async function confirm(ctx, memberId, conversationId, body) {
  const conv = requireOwnedConversation(ctx.db, memberId, conversationId);
  const version = body.preview_version;
  if (typeof version !== 'string' || !/^sha256:[0-9a-f]{64}$/.test(version)) {
    throw validationFailed('Please review the details again.', { preview_version: version === undefined ? 'required' : 'format' });
  }
  const step = claimStep(ctx, memberId, conv.id, version);
  if (step.response) return step.response;

  const { payload } = step.claim;
  const result = await ctx.jira.createRequest({ summary: payload.ticket_summary, description: payload.ticket_description });
  const row = finalizeStep(ctx, conv.id, step.claim, result);
  const status = toStatus(row, ctx.now());
  if (row.state === 'created') return { httpStatus: 201, body: { escalation: status, replayed: false } };
  if (row.state === 'failed') {
    return { httpStatus: 502, body: { error: 'jira_unavailable', message: MESSAGES.unavailable, details: { escalation: status } } };
  }
  return { httpStatus: 202, body: { escalation: status, replayed: false } };
}

// "Check again": rules 1-7 of the reconcile contract, in order.
async function reconcile(ctx, memberId, conversationId) {
  const conv = requireOwnedConversation(ctx.db, memberId, conversationId);
  const db = ctx.db;
  const done = (outcome, searched = false) => ({
    escalation: toStatus(getEscalation(db, conv.id), ctx.now()),
    reconciliation: { outcome, searched },
  });

  const gate = transaction(db, () => {
    const now = ctx.now();
    let row = getEscalation(db, conv.id);
    if (!row || row.state === 'created' || row.state === 'failed') return 'not_applicable';
    if (row.state === 'in_progress') {
      if (now.getTime() - Date.parse(row.attempt_started_at) < INDEX_WAIT_MS) return 'in_progress';
      markStaleUncertain(db, row, isoTimestamp(now));
      row = getEscalation(db, conv.id);
    }
    if (now.getTime() - Date.parse(row.attempt_started_at) < INDEX_WAIT_MS) return 'waiting_for_index';
    if (row.last_reconciled_at && now.getTime() - Date.parse(row.last_reconciled_at) < SEARCH_THROTTLE_MS) return 'throttled';
    if (!ctx.config.jira.configured) return 'search_unavailable';
    return { attemptStartedAt: row.attempt_started_at };
  });
  if (typeof gate === 'string') return done(gate);

  const search = await ctx.jira.searchMarker(conv.id, gate.attemptStartedAt);

  const outcome = transaction(db, () => {
    const nowIso = isoTimestamp(ctx.now());
    const row = getEscalation(db, conv.id);
    db.prepare('UPDATE escalations SET last_reconciled_at = ? WHERE id = ?').run(nowIso, row.id);
    if (!search.ok) {
      addEvent(db, row.id, 'search_error', { error: search.error }, nowIso);
      log.info('escalation.reconcile', { conversation_id: conv.id, outcome: 'search_failed' });
      return 'search_failed';
    }
    if (search.matches.length === 0) {
      addEvent(db, row.id, 'search_empty', { project: search.projectKey }, nowIso);
      log.info('escalation.reconcile', { conversation_id: conv.id, outcome: 'not_found_yet' });
      return 'not_found_yet';
    }
    const adopted = search.matches[0].key;
    const keys = search.matches.map((m) => m.key);
    addEvent(db, row.id, 'search_found', { adopted_key: adopted, keys, extra_keys_for_staff_to_merge: keys.slice(1) }, nowIso);
    const changed = db.prepare(`UPDATE escalations SET state = 'created', jira_issue_key = ?, resolved_by = 'system',
      last_error_code = NULL, updated_at = ? WHERE id = ? AND state = 'uncertain'`).run(adopted, nowIso, row.id);
    if (changed.changes === 1) logState(conv.id, 'uncertain', 'created', { jira_issue_key: adopted, via: 'search' });
    if (keys.length > 1) log.warn('escalation.multiple_tickets', { conversation_id: conv.id, keys });
    return 'adopted';
  });
  return done(outcome, true);
}

module.exports = { preview, confirm, reconcile, getStatus, openOfferTrigger };
