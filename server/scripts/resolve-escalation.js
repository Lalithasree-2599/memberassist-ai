// Operator tool for escalations stuck in "uncertain". Not an HTTP endpoint.
//
//   node scripts/resolve-escalation.js --conversation <id> --ticket <KEY> --operator "<name>" --note "<text>"
//   node scripts/resolve-escalation.js --conversation <id> --confirm-not-created --operator "<name>" --note "<text>"
//   node scripts/resolve-escalation.js --conversation <id> --show
//
// --ticket               verifies the issue directly in Jira (it must exist and its
//                        summary must contain [MA-<id>]), then records it as created.
// --confirm-not-created  runs the authoritative issue-key scan (scripts/lib/evidenceScan.js);
//                        only a complete scan with no match lets you type CONFIRM, which
//                        marks it failed so the member can confirm again.
// --show                 prints the escalation and its full history; changes nothing.
//
// Exit codes: 0 success (or --show), 1 refused, 2 usage error.

const path = require('node:path');
const readline = require('node:readline');
const { parseArgs } = require('node:util');

require('dotenv').config({ path: process.env.DOTENV_PATH || path.join(__dirname, '..', '.env'), quiet: true });

const { loadConfig } = require('../config');
const { openDb, transaction } = require('../db/connection');
const { isValidId } = require('../lib/ids');
const { isoTimestamp } = require('../lib/dates');
const { createJiraClient } = require('../services/jiraClient');
const { getEscalation, toStatus, addEvent } = require('../services/escalationStatus');
const { Refusal, verifyTicket, issueKeyScan } = require('./lib/evidenceScan');

const USAGE = `Usage:
  node scripts/resolve-escalation.js --conversation <id> --ticket <KEY> --operator "<name>" --note "<text>"
  node scripts/resolve-escalation.js --conversation <id> --confirm-not-created --operator "<name>" --note "<text>"
  node scripts/resolve-escalation.js --conversation <id> --show
Rules: exactly one of --ticket, --confirm-not-created or --show. --operator is 2-80 characters,
--note is 20-1000 characters (both required except with --show).`;

function usageError(message) {
  console.error(`Usage error: ${message}\n\n${USAGE}`);
  process.exit(2);
}

// Conversation IDs (and notes) may start with "-", so a value option always
// takes the next word as its value: "--conversation -Ab3..." works.
const VALUE_OPTIONS = ['--conversation', '--ticket', '--operator', '--note'];
function joinValues(raw) {
  const out = [];
  for (let i = 0; i < raw.length; i += 1) {
    if (VALUE_OPTIONS.includes(raw[i]) && i + 1 < raw.length) {
      out.push(`${raw[i]}=${raw[i + 1]}`);
      i += 1;
    } else {
      out.push(raw[i]);
    }
  }
  return out;
}

function readArgs() {
  let values;
  try {
    ({ values } = parseArgs({
      args: joinValues(process.argv.slice(2)),
      options: {
        conversation: { type: 'string' },
        ticket: { type: 'string' },
        'confirm-not-created': { type: 'boolean' },
        show: { type: 'boolean' },
        operator: { type: 'string' },
        note: { type: 'string' },
      },
      strict: true,
      allowPositionals: false,
    }));
  } catch (err) {
    return usageError(err.message);
  }
  const chosen = ['ticket', 'confirm-not-created', 'show'].filter((k) => values[k] !== undefined);
  if (!values.conversation) usageError('--conversation is required.');
  if (chosen.length !== 1) usageError('choose exactly one of --ticket, --confirm-not-created or --show.');
  const action = chosen[0];
  if (action !== 'show') {
    values.operator = (values.operator || '').trim();
    values.note = (values.note || '').trim();
    if (values.operator.length < 2 || values.operator.length > 80) usageError('--operator is required (2 to 80 characters).');
    if (values.note.length < 20 || values.note.length > 1000) usageError('--note is required (20 to 1,000 characters).');
  }
  if (action === 'ticket' && !/^[A-Z][A-Z0-9_]*-\d+$/.test(values.ticket || '')) usageError('--ticket must look like MS-142.');
  return { ...values, action };
}

// Reads one line from stdin (works when typed, or piped in by a test).
function ask(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, terminal: false });
    let answered = false;
    process.stdout.write(question);
    rl.once('line', (line) => { answered = true; rl.close(); resolve(line.trim()); });
    rl.once('close', () => { if (!answered) resolve(''); });
  });
}

function show(db, conversationId, row) {
  if (!row) {
    console.log(`Conversation ${conversationId} has no escalation.`);
    return;
  }
  console.log(JSON.stringify(toStatus(row, new Date()), null, 2));
  console.log('\nHistory:');
  db.prepare('SELECT event, detail, created_at FROM escalation_events WHERE escalation_id = ? ORDER BY id').all(row.id)
    .forEach((e) => console.log(`  ${e.created_at}  ${e.event}${e.detail ? '  ' + e.detail : ''}`));
}

function printScan(evidence, args) {
  console.log("Authoritative issue-key scan complete. No ticket carries this conversation's marker.");
  console.log(`  Project:         ${evidence.project}`);
  console.log(`  Window:          ${evidence.window_start} to ${evidence.window_end}`);
  console.log(`  Marker search:   ${evidence.marker_search}`);
  console.log(`  Keys checked:    ${evidence.range} (${evidence.issues_checked} issues)`);
  console.log(`  Beyond the top:  ${evidence.probe_beyond_top}`);
  console.log(`  Operator:        ${args.operator}`);
  console.log(`  Note:            ${args.note}`);
}

// One IMMEDIATE transaction that re-checks the row is still the same uncertain attempt.
function applyChange(db, conversationId, row, change) {
  transaction(db, () => {
    const current = getEscalation(db, conversationId);
    if (current.state !== 'uncertain' || current.attempt_started_at !== row.attempt_started_at) {
      throw new Refusal('not_uncertain', `The escalation changed to ${current.state} while the script was running.`, { state: current.state });
    }
    change(isoTimestamp(new Date()));
  });
}

async function resolve(db, conversationId, row, args, jira) {
  if (!row || row.state !== 'uncertain') {
    throw new Refusal('not_uncertain', `Only uncertain escalations can be resolved; this one is ${row ? row.state : 'absent'}.`, { state: row ? row.state : null });
  }
  const marker = `MA-${conversationId}`;

  if (args.action === 'ticket') {
    const issue = await verifyTicket(jira, marker, args.ticket);
    applyChange(db, conversationId, row, (nowIso) => {
      db.prepare(`UPDATE escalations SET state = 'created', jira_issue_key = ?, resolved_by = 'operator', updated_at = ? WHERE id = ?`)
        .run(args.ticket, nowIso, row.id);
      addEvent(db, row.id, 'operator_ticket_recorded', { operator: args.operator, note: args.note, verified_key: args.ticket, verified_summary: issue.summary }, nowIso);
    });
    console.log(`Recorded ${args.ticket} for conversation ${conversationId}. The escalation is now created (resolved by operator).`);
    return;
  }

  const evidence = await issueKeyScan(jira, conversationId, row.attempt_started_at, new Date());
  printScan(evidence, args);
  const answer = await ask('Type CONFIRM to mark this escalation as not created (anything else aborts): ');
  if (answer !== 'CONFIRM') throw new Refusal('aborted', 'Aborted: CONFIRM was not typed. Nothing changed.', evidence);
  applyChange(db, conversationId, row, (nowIso) => {
    db.prepare(`UPDATE escalations SET state = 'failed', last_error_code = 'operator_confirmed_not_created',
      last_error_detail = 'Operator confirmed no ticket exists', resolved_by = 'operator', updated_at = ? WHERE id = ?`).run(nowIso, row.id);
    addEvent(db, row.id, 'operator_confirmed_not_created', { operator: args.operator, note: args.note, evidence }, nowIso);
  });
  console.log('\nDone. The escalation is now failed (operator confirmed not created). The member can confirm again.');
}

async function main() {
  const args = readArgs();
  const config = loadConfig(process.env);
  const db = openDb(config.dbPath);
  try {
    const id = args.conversation;
    const conv = isValidId(id) ? db.prepare('SELECT id FROM conversations WHERE id = ?').get(id) : null;
    if (!conv) {
      console.error(`REFUSED (not_uncertain): no conversation ${id} exists.`);
      return 1;
    }
    const row = getEscalation(db, id);
    if (args.action === 'show') {
      show(db, id, row);
      return 0;
    }
    try {
      await resolve(db, id, row, args, config.jira.configured ? createJiraClient(config.jira) : null);
      return 0;
    } catch (err) {
      if (!(err instanceof Refusal)) throw err;
      if (row) {
        transaction(db, () => addEvent(db, row.id, 'operator_refused',
          { operator: args.operator, reason: err.reason, evidence: err.evidence }, isoTimestamp(new Date())));
      }
      console.error(`REFUSED (${err.reason}): ${err.message}`);
      return 1;
    }
  } finally {
    db.close();
  }
}

main().then((code) => process.exit(code)).catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
