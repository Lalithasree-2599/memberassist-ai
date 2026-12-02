// Stand-in Jira: a small local server that imitates the Jira endpoints the
// backend uses, so escalation can be tested without a real Jira site.
// It never contacts anything external.
//
// Run:     npm run jira:standin            (port 4010, or PORT=xxxx)
// Point:   JIRA_BASE_URL=http://localhost:4010 plus any values for the other
//          four JIRA_* settings in server/.env
//
// Imitated endpoints
//   POST /rest/servicedeskapi/request            create a request (ticket)
//   GET  /rest/servicedeskapi/servicedesk/:id    returns { projectKey: "MS" }
//   POST /rest/api/3/search/jql                  simple JQL: project, summary ~, created >= / <, ORDER BY created
//   GET  /rest/api/3/issue/:key                  direct issue read
//
// Control endpoints (stand-in only, never in the app)
//   GET  /__control/state                        modes, call counts (search, issue_read, servicedesk), attempts, issues
//   POST /__control/reset                        clear issues/counters, modes back to normal; { next_number }
//   POST /__control/mode                         { create, create_delay_ms, search, search_lag_ms,
//                                                  issue_read, error_keys, servicedesk, next_number }
//   POST /__control/issues                       { issues: [{ number|key, summary, created, indexed }],
//                                                  range: { from, to, summary, created, indexed },
//                                                  delete: [keys], unindex: [keys] }
//   GET  /__control/counters?marker=MA-xxx       { marker, create_attempts, tickets_created }
//   GET  /__control/requests                     create request bodies received (newest last)
//
// create modes: success, success_no_key, reject_400, reject_401, reject_403, reject_404,
//   reject_429, error_500, create_then_500, timeout, create_then_timeout, drop, create_then_drop
// search modes: normal, empty, error, timeout, unreadable

const http = require('node:http');

const PROJECT = 'MS';
const CREATE_MODES = ['success', 'success_no_key', 'reject_400', 'reject_401', 'reject_403', 'reject_404',
  'reject_429', 'error_500', 'create_then_500', 'timeout', 'create_then_timeout', 'drop', 'create_then_drop'];
const SEARCH_MODES = ['normal', 'empty', 'error', 'timeout', 'unreadable'];

function defaultModes() {
  return { create: 'success', create_delay_ms: 0, search: 'normal', search_lag_ms: 0, issue_read: 'normal', error_keys: [], servicedesk: 'normal' };
}

function createState(nextNumber = 142) {
  return { modes: defaultModes(), nextNumber, issues: new Map(), attempts: new Map(), requests: [], calls: { search: 0, issue_read: 0, servicedesk: 0 } };
}

// Jira's timestamp style: 2026-12-01T20:04:00.000+0000
function jiraTime(ms) {
  return new Date(ms).toISOString().replace('Z', '+0000');
}

// Accepts "YYYY-MM-DD", "YYYY-MM-DD HH:mm" or ISO; treated as UTC.
function parseTime(value) {
  if (typeof value === 'number') return value;
  const v = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return Date.parse(`${v}T00:00:00Z`);
  if (/^\d{4}[-/]\d{2}[-/]\d{2} \d{2}:\d{2}$/.test(v)) return Date.parse(`${v.replace(/\//g, '-').replace(' ', 'T')}:00Z`);
  return Date.parse(v);
}

function markerOf(summary) {
  const m = /\[(MA-[A-Za-z0-9_-]{12})\]/.exec(summary || '');
  return m ? m[1] : '(none)';
}

function addIssue(state, { number, key, summary, description = '', created = Date.now(), indexed = true }) {
  const n = number ?? (key ? Number(String(key).split('-').pop()) : state.nextNumber);
  const k = `${PROJECT}-${n}`;
  state.issues.set(k, { key: k, number: n, summary, description, created: parseTime(created), indexed, deleted: false });
  if (n >= state.nextNumber) state.nextNumber = n + 1;
  return state.issues.get(k);
}

function counters(state, marker) {
  const ticketsCreated = [...state.issues.values()].filter((i) => !i.deleted && (i.summary || '').includes(`[${marker}]`)).length;
  return { marker, create_attempts: state.attempts.get(marker) || 0, tickets_created: ticketsCreated };
}

function runJql(state, jql) {
  const project = /project\s*=\s*"?([A-Z0-9_]+)"?/.exec(jql)?.[1];
  const text = /summary\s*~\s*"\\"(.+?)\\""/.exec(jql)?.[1];
  const from = /created\s*>=\s*"([^"]+)"/.exec(jql)?.[1];
  const before = /created\s*<\s*"([^"]+)"/.exec(jql)?.[1];
  const desc = /ORDER BY created DESC/i.test(jql);
  const visibleAfter = Date.now() - state.modes.search_lag_ms;
  let list = [...state.issues.values()].filter((i) => !i.deleted && i.indexed && (project ? project === PROJECT : true));
  if (state.modes.search_lag_ms > 0) list = list.filter((i) => i.created <= visibleAfter);
  if (text) list = list.filter((i) => i.summary.includes(text));
  if (from) list = list.filter((i) => i.created >= parseTime(from));
  if (before) list = list.filter((i) => i.created < parseTime(before));
  list.sort((a, b) => (a.created - b.created) || (a.number - b.number));
  if (desc) list.reverse();
  return list;
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (chunk) => { data += chunk; });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        resolve(null);
      }
    });
  });
}

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

async function handleCreate(state, req, res, body) {
  const summary = body?.requestFieldValues?.summary || '';
  const marker = markerOf(summary);
  state.attempts.set(marker, (state.attempts.get(marker) || 0) + 1);
  state.requests.push({ serviceDeskId: body?.serviceDeskId, requestTypeId: body?.requestTypeId, summary, description: body?.requestFieldValues?.description, received_at: new Date().toISOString() });
  const mode = state.modes.create;
  const createsTicket = ['success', 'success_no_key', 'create_then_500', 'create_then_timeout', 'create_then_drop'].includes(mode);
  const issue = createsTicket ? addIssue(state, { summary, description: body?.requestFieldValues?.description }) : null;
  if (state.modes.create_delay_ms) await delay(state.modes.create_delay_ms);

  if (mode === 'success') return send(res, 201, { issueId: String(10000 + issue.number), issueKey: issue.key, requestTypeId: body.requestTypeId, serviceDeskId: body.serviceDeskId });
  if (mode === 'success_no_key') return send(res, 201, { status: 'created' });
  if (mode.startsWith('reject_')) return send(res, Number(mode.slice(7)), { errorMessage: 'Rejected by stand-in Jira' });
  if (mode === 'error_500' || mode === 'create_then_500') return send(res, 500, { errorMessage: 'Internal error' });
  if (mode === 'drop' || mode === 'create_then_drop') return req.socket.destroy();
  return undefined; // timeout modes: never answer
}

async function handle(state, req, res) {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  const body = req.method === 'POST' ? await readBody(req) : null;

  // ---- control API ----
  if (p === '/__control/state') {
    return send(res, 200, { modes: state.modes, next_number: state.nextNumber, calls: state.calls, attempts: Object.fromEntries(state.attempts), issues: [...state.issues.values()].map((i) => ({ ...i, created: jiraTime(i.created) })) });
  }
  if (p === '/__control/reset' && req.method === 'POST') {
    const fresh = createState(body?.next_number ?? 142);
    Object.assign(state, fresh);
    return send(res, 200, { ok: true });
  }
  if (p === '/__control/mode' && req.method === 'POST') {
    if (body?.create && !CREATE_MODES.includes(body.create)) return send(res, 400, { error: `create must be one of ${CREATE_MODES.join(', ')}` });
    if (body?.search && !SEARCH_MODES.includes(body.search)) return send(res, 400, { error: `search must be one of ${SEARCH_MODES.join(', ')}` });
    for (const k of Object.keys(defaultModes())) if (body && body[k] !== undefined) state.modes[k] = body[k];
    if (body?.next_number) state.nextNumber = body.next_number;
    return send(res, 200, { modes: state.modes, next_number: state.nextNumber });
  }
  if (p === '/__control/issues' && req.method === 'POST') {
    (body?.issues || []).forEach((i) => addIssue(state, i));
    if (body?.range) {
      const r = body.range;
      for (let n = r.from; n <= r.to; n += 1) addIssue(state, { number: n, summary: r.summary || `Unrelated request ${n}`, created: r.created ?? Date.now(), indexed: r.indexed ?? true });
    }
    (body?.delete || []).forEach((k) => { if (state.issues.has(k)) state.issues.get(k).deleted = true; });
    (body?.unindex || []).forEach((k) => { if (state.issues.has(k)) state.issues.get(k).indexed = false; });
    return send(res, 200, { ok: true, count: state.issues.size, next_number: state.nextNumber });
  }
  if (p === '/__control/counters') {
    const marker = url.searchParams.get('marker');
    if (marker) return send(res, 200, counters(state, marker));
    return send(res, 200, { counters: [...state.attempts.keys()].map((m) => counters(state, m)) });
  }
  if (p === '/__control/requests') return send(res, 200, { requests: state.requests });

  // ---- imitated Jira API ----
  if (!/^Basic .+/.test(req.headers.authorization || '')) return send(res, 401, { errorMessage: 'Unauthorized' });

  if (p === '/rest/servicedeskapi/request' && req.method === 'POST') return handleCreate(state, req, res, body);

  const desk = /^\/rest\/servicedeskapi\/servicedesk\/([^/]+)$/.exec(p);
  if (desk && req.method === 'GET') {
    state.calls.servicedesk += 1;
    if (state.modes.servicedesk === 'error') return send(res, 500, { errorMessage: 'Service desk lookup failed' });
    return send(res, 200, { id: desk[1], projectId: '10000', projectName: 'Member Support', projectKey: PROJECT });
  }

  if (p === '/rest/api/3/search/jql' && req.method === 'POST') {
    state.calls.search += 1;
    const mode = state.modes.search;
    if (mode === 'timeout') return undefined;
    if (mode === 'error') return send(res, 500, { errorMessages: ['Search failed'] });
    if (mode === 'unreadable') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{not json'); }
    if (!body || typeof body.jql !== 'string') return send(res, 400, { errorMessages: ['jql is required'] });
    const found = mode === 'empty' ? [] : runJql(state, body.jql);
    const max = Number(body.maxResults) || 50;
    return send(res, 200, {
      issues: found.slice(0, max).map((i) => ({ id: String(10000 + i.number), key: i.key, fields: { summary: i.summary, created: jiraTime(i.created) } })),
      isLast: found.length <= max,
    });
  }

  const issue = /^\/rest\/api\/3\/issue\/([^/]+)$/.exec(p);
  if (issue && req.method === 'GET') {
    state.calls.issue_read += 1;
    const key = decodeURIComponent(issue[1]);
    if (state.modes.issue_read === 'error' || state.modes.error_keys.includes(key)) return send(res, 500, { errorMessages: ['Read failed'] });
    const found = state.issues.get(key);
    if (!found || found.deleted) return send(res, 404, { errorMessages: ['Issue does not exist or you do not have permission to see it.'] });
    return send(res, 200, { id: String(10000 + found.number), key: found.key, fields: { summary: found.summary, created: jiraTime(found.created) } });
  }

  return send(res, 404, { errorMessage: 'Not found in stand-in Jira' });
}

// Starts the stand-in. Resolves to { url, port, state, close() }.
function startStandin({ port = 0, host = '127.0.0.1' } = {}) {
  const state = createState();
  const server = http.createServer((req, res) => {
    handle(state, req, res).catch((err) => send(res, 500, { errorMessage: err.message }));
  });
  return new Promise((resolve) => {
    server.listen(port, host, () => {
      const actual = server.address().port;
      resolve({
        url: `http://${host === '0.0.0.0' ? 'localhost' : host}:${actual}`,
        port: actual,
        state,
        close: () => new Promise((done) => { server.closeAllConnections(); server.close(() => done()); }),
      });
    });
  });
}

module.exports = { startStandin, PROJECT };

if (require.main === module) {
  const port = Number(process.env.PORT) || 4010;
  startStandin({ port, host: '127.0.0.1' }).then(({ url }) => {
    console.log(`Stand-in Jira listening on ${url} (project key ${PROJECT}, next issue ${PROJECT}-142)`);
    console.log('Point the server at it: JIRA_BASE_URL=' + url + ' plus any values for the other four JIRA_* settings.');
    console.log('Control: POST /__control/mode {"create":"timeout"} | GET /__control/counters?marker=MA-<id> | POST /__control/reset');
  });
}
