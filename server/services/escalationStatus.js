// Reading escalation rows and shaping the contract's "Escalation status object".

const { reasonObject } = require('../lib/reasons');
const { isoTimestamp } = require('../lib/dates');

const INDEX_WAIT_MS = 2 * 60 * 1000; // Jira search index lag, and the stale in_progress limit
const SEARCH_THROTTLE_MS = 30 * 1000;
const CONTACT_OFFICE_MS = 24 * 60 * 60 * 1000;

function getEscalation(db, conversationId) {
  return db.prepare('SELECT * FROM escalations WHERE conversation_id = ?').get(conversationId);
}

function nextCheckAfter(row) {
  const afterWait = Date.parse(row.attempt_started_at) + INDEX_WAIT_MS;
  const afterThrottle = row.last_reconciled_at ? Date.parse(row.last_reconciled_at) + SEARCH_THROTTLE_MS : 0;
  return isoTimestamp(new Date(Math.max(afterWait, afterThrottle)));
}

// `now` is a Date. Returns null when there is no escalation.
function toStatus(row, now) {
  if (!row) return null;
  const state = row.state;
  return {
    state,
    reason: reasonObject(row.reason),
    conversation_marker: `MA-${row.conversation_id}`,
    jira_issue_key: state === 'created' ? row.jira_issue_key : null,
    attempt_count: row.attempt_count,
    attempt_started_at: row.attempt_started_at,
    last_reconciled_at: row.last_reconciled_at,
    resolved_by: row.resolved_by,
    failure: state === 'failed' ? { code: row.last_error_code, retryable: true } : null,
    uncertain: state === 'uncertain'
      ? {
        next_check_after: nextCheckAfter(row),
        contact_office: now.getTime() - Date.parse(row.attempt_started_at) > CONTACT_OFFICE_MS,
      }
      : null,
    actions: { can_confirm: state === 'failed', can_check_again: state === 'uncertain' || state === 'in_progress' },
    poll_after_ms: state === 'in_progress' ? 2000 : null,
    updated_at: row.updated_at,
  };
}

function addEvent(db, escalationId, event, detail, nowIso) {
  db.prepare('INSERT INTO escalation_events (escalation_id, event, detail, created_at) VALUES (?, ?, ?, ?)')
    .run(escalationId, event, detail ? JSON.stringify(detail) : null, nowIso);
}

module.exports = { INDEX_WAIT_MS, SEARCH_THROTTLE_MS, CONTACT_OFFICE_MS, getEscalation, toStatus, addEvent };
