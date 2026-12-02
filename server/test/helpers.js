// Shared test wiring: a temp database, a random JWT secret, the real app
// on a random port, a controllable clock, and small fetch helpers.
// Tests use the five real demo logins only. No back doors.

process.env.LOG_LEVEL = 'silent';

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { seed } = require('../db/seed');
const { createApp } = require('../app');
const { loadConfig } = require('../config');
const { startStandin } = require('./standin-jira');

const PASSWORD = 'MemberAssist-Demo-2026';
const P = {
  P1: 'priya.raman@example.org',
  P2: 'daniel.kim@example.org',
  P3: 'sofia.alvarez@example.org',
  P4: 'james.oconnor@example.org',
  P5: 'marcus.okafor@example.org',
};

function tempDbPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'memberassist-test-'));
  return path.join(dir, 'test.db');
}

function randomSecret() {
  return crypto.randomBytes(48).toString('base64url');
}

function jiraEnv(url) {
  return {
    JIRA_BASE_URL: url,
    JIRA_EMAIL: 'api-user@example.org',
    JIRA_API_TOKEN: 'standin-test-token',
    JIRA_SERVICE_DESK_ID: '3',
    JIRA_REQUEST_TYPE_ID: '17',
  };
}

function makeClock() {
  const clock = { t: Date.now() };
  clock.now = () => new Date(clock.t);
  clock.advance = (ms) => { clock.t += ms; };
  return clock;
}

// Starts the real app. Options: jiraUrl (stand-in URL or null), timeoutMs.
async function startApp({ jiraUrl = null, timeoutMs, dbPath } = {}) {
  const file = dbPath || tempDbPath();
  if (!dbPath) seed({ dbPath: file, log: () => {} });
  const env = { JWT_SECRET: randomSecret(), DB_PATH: file, ...(jiraUrl ? jiraEnv(jiraUrl) : {}) };
  const config = loadConfig(env);
  if (timeoutMs) config.jira.timeoutMs = timeoutMs;
  const clock = makeClock();
  const app = createApp({ config, now: clock.now });
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    base, clock, config, env, dbPath: file, db: app.locals.ctx.db,
    close: () => new Promise((resolve) => { server.closeAllConnections(); server.close(() => { app.locals.close(); resolve(); }); }),
  };
}

async function req(base, method, urlPath, { token, body, headers = {}, raw } = {}) {
  const h = { ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  if (body !== undefined || raw !== undefined) h['Content-Type'] = h['Content-Type'] || 'application/json';
  const res = await fetch(base + urlPath, { method, headers: h, body: raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  return { status: res.status, body: json, headers: res.headers, text };
}

async function login(base, email, password = PASSWORD) {
  const res = await req(base, 'POST', '/auth/login', { body: { email, password } });
  if (res.status !== 200) throw new Error(`login failed for ${email}: ${res.status}`);
  return res.body.access_token;
}

async function newConversation(base, token) {
  const res = await req(base, 'POST', '/conversations', { token, body: {} });
  return res.body.conversation.id;
}

async function send(base, token, convId, text) {
  return req(base, 'POST', `/conversations/${convId}/messages`, { token, body: { body: text } });
}

// A conversation whose newest reply carries an open offer, plus its preview.
async function conversationWithOffer(base, token, question = 'Can you book my flight to the conference?') {
  const convId = await newConversation(base, token);
  const sent = await send(base, token, convId, question);
  const preview = await req(base, 'GET', `/conversations/${convId}/escalation/preview`, { token });
  return { convId, sent: sent.body, preview: preview.body };
}

function confirm(base, token, convId, previewVersion) {
  return req(base, 'POST', `/conversations/${convId}/escalation`, { token, body: { preview_version: previewVersion } });
}

async function counters(jiraUrl, convId) {
  const res = await fetch(`${jiraUrl}/__control/counters?marker=MA-${convId}`);
  return res.json();
}

async function jiraControl(jiraUrl, what, body) {
  const res = await fetch(`${jiraUrl}/__control/${what}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  return res.json();
}

function events(db, convId) {
  return db.prepare(`SELECT ev.event, ev.detail FROM escalation_events ev JOIN escalations e ON e.id = ev.escalation_id
    WHERE e.conversation_id = ? ORDER BY ev.id`).all(convId).map((e) => ({ event: e.event, detail: e.detail ? JSON.parse(e.detail) : null }));
}

function escalationRow(db, convId) {
  return db.prepare('SELECT * FROM escalations WHERE conversation_id = ?').get(convId);
}

// Moves an escalation's attempt (and last search) into the past: fixture data setup.
function ageAttempt(db, convId, ms) {
  const row = escalationRow(db, convId);
  const shift = (iso) => (iso ? new Date(Date.parse(iso) - ms).toISOString().replace(/\.\d{3}Z$/, 'Z') : null);
  db.prepare('UPDATE escalations SET attempt_started_at = ?, last_reconciled_at = ? WHERE id = ?')
    .run(shift(row.attempt_started_at), shift(row.last_reconciled_at), row.id);
}

module.exports = {
  PASSWORD, P, tempDbPath, randomSecret, jiraEnv, makeClock, startApp, startStandin, req, login, newConversation, send,
  conversationWithOffer, confirm, counters, jiraControl, events, escalationRow, ageAttempt,
};
