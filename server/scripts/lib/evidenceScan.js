// Evidence gathering for scripts/resolve-escalation.js.
//   verifyTicket   --ticket: read the issue directly; it must exist and carry the marker.
//   issueKeyScan   --confirm-not-created: the authoritative issue-key scan.
// Both throw a Refusal (reason + evidence) when the evidence isn't good enough.

const { isoTimestamp } = require('../../lib/dates');
const { issueNumber } = require('../../services/jiraClient');

const MINUTE = 60 * 1000;
const MIN_WAIT_MS = 75 * MINUTE;
const WINDOW_BEFORE_MS = 10 * MINUTE;
const WINDOW_AFTER_MS = 60 * MINUTE;
// JQL date literals are read in the Jira user's time zone, so the lower-bound
// search starts 14 hours earlier. That only widens the scan; it can't miss an issue.
const JQL_TIMEZONE_MARGIN_MS = 14 * 60 * MINUTE;
const PROBE_COUNT = 20;
const MAX_RANGE = 500;

class Refusal extends Error {
  constructor(reason, message, evidence = {}) {
    super(message);
    this.reason = reason;
    this.evidence = evidence;
  }
}

function jqlTime(ms) {
  return new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
}

async function verifyTicket(jira, marker, key) {
  if (!jira) throw new Refusal('ticket_not_verified', 'Jira is not configured, so the ticket cannot be verified.', { key, jira_configured: false });
  const issue = await jira.getIssue(key);
  if (issue.status === 'not_found') throw new Refusal('ticket_not_verified', `${key} does not exist in Jira (or is not visible to the API user).`, { key, result: 'not_found' });
  if (issue.status !== 'found') throw new Refusal('ticket_not_verified', `Jira could not be read for ${key} (${issue.error}).`, { key, result: 'error', error: issue.error });
  if (!issue.summary.includes(`[${marker}]`)) {
    throw new Refusal('ticket_not_verified', `${key} exists but its summary does not contain [${marker}].`, { key, result: 'marker_missing', summary: issue.summary });
  }
  return issue;
}

async function readAll(jira, keys) {
  const results = [];
  for (let i = 0; i < keys.length; i += 10) {
    results.push(...(await Promise.all(keys.slice(i, i + 10).map((k) => jira.getIssue(k)))));
  }
  return results;
}

// Every step must pass, in the contract's order. Returns the evidence object.
async function issueKeyScan(jira, conversationId, attemptStartedAt, now) {
  const marker = `MA-${conversationId}`;
  const started = Date.parse(attemptStartedAt);
  const evidence = {
    method: 'issue_key_scan',
    window_start: isoTimestamp(new Date(started - WINDOW_BEFORE_MS)),
    window_end: isoTimestamp(new Date(started + WINDOW_AFTER_MS)),
  };

  // 1. Timing.
  if (now.getTime() - started < MIN_WAIT_MS) {
    const minutes = Math.ceil((started + MIN_WAIT_MS - now.getTime()) / MINUTE);
    throw new Refusal('too_early', `Too early: the scan needs 75 minutes after the attempt started. Try again in about ${minutes} minute(s).`, evidence);
  }
  // 7. Jira availability (checked as each step runs).
  if (!jira) throw new Refusal('evidence_unavailable', 'Jira is not configured, so no evidence can be gathered.', { ...evidence, jira_configured: false });
  let project;
  try {
    project = await jira.getProjectKey();
  } catch (err) {
    throw new Refusal('evidence_unavailable', 'The service desk project could not be looked up.', { ...evidence, error: err.message });
  }
  evidence.project = project;

  // 2. Marker search first.
  const found = await jira.searchMarker(conversationId, attemptStartedAt);
  if (!found.ok) throw new Refusal('evidence_unavailable', `The marker search failed (${found.error}).`, { ...evidence, marker_search: 'failed' });
  if (found.matches.length) {
    const keys = found.matches.map((m) => m.key);
    throw new Refusal('match_found', `A ticket with [${marker}] exists: ${keys.join(', ')}. Use --ticket ${keys[0]} instead.`, { ...evidence, marker_search: keys });
  }
  evidence.marker_search = 'no match';

  // 3. Lower bound.
  const lowerFrom = started - WINDOW_BEFORE_MS - JQL_TIMEZONE_MARGIN_MS;
  const lower = await jira.search(`project = "${project}" AND created < "${jqlTime(lowerFrom)}" ORDER BY created DESC`, 1);
  if (!lower.ok) throw new Refusal('evidence_unavailable', `The lower-bound search failed (${lower.error}).`, evidence);
  const nLow = lower.issues.length ? issueNumber(lower.issues[0].key) : 0;

  // 4. Upper bound, then probe the next 20 keys directly.
  const upper = await jira.search(`project = "${project}" ORDER BY created DESC`, 1);
  if (!upper.ok) throw new Refusal('evidence_unavailable', `The upper-bound search failed (${upper.error}).`, evidence);
  const nHigh = upper.issues.length ? issueNumber(upper.issues[0].key) : 0;
  Object.assign(evidence, { lower_bound_created_before: jqlTime(lowerFrom), n_low: nLow, n_high: nHigh });

  const probeKeys = Array.from({ length: PROBE_COUNT }, (_, i) => `${project}-${nHigh + 1 + i}`);
  const probes = await readAll(jira, probeKeys);
  const beyond = probeKeys.filter((k, i) => probes[i].status === 'found');
  if (beyond.length) {
    throw new Refusal('issues_beyond_index', `Issues exist beyond the newest indexed issue: ${beyond.join(', ')}. Jira's search index is behind; try again later.`, { ...evidence, beyond_top: beyond });
  }
  const probeErrors = probeKeys.filter((k, i) => probes[i].status === 'error');
  if (probeErrors.length) {
    throw new Refusal('incomplete_scan', `These keys beyond the top could not be read: ${probeErrors.join(', ')}.`, { ...evidence, unreadable_keys: probeErrors });
  }
  evidence.probe_beyond_top = `${probeKeys[0]}..${probeKeys[PROBE_COUNT - 1]} all not found`;

  // 5. Range limit.
  if (nHigh - nLow > MAX_RANGE) throw new Refusal('range_too_large', `${nHigh - nLow} keys to check is more than the ${MAX_RANGE}-key limit.`, evidence);

  // 6. Direct read of every key in the range.
  const keys = [];
  for (let n = nLow + 1; n <= nHigh; n += 1) keys.push(`${project}-${n}`);
  const results = await readAll(jira, keys);
  const missing = keys.filter((k, i) => results[i].status !== 'found');
  const matches = keys.filter((k, i) => results[i].status === 'found' && results[i].summary.includes(`[${marker}]`));
  evidence.range = keys.length ? `${keys[0]}..${keys[keys.length - 1]}` : 'none (no issues in range)';
  evidence.issues_checked = keys.length;
  if (matches.length) {
    throw new Refusal('match_found', `A ticket with [${marker}] exists: ${matches.join(', ')}. Use --ticket ${matches[0]} instead.`, { ...evidence, matches });
  }
  if (missing.length) {
    throw new Refusal('incomplete_scan', `Incomplete scan: these keys were missing or unreadable: ${missing.join(', ')}.`, { ...evidence, missing_keys: missing });
  }
  return evidence;
}

module.exports = { Refusal, verifyTicket, issueKeyScan };
