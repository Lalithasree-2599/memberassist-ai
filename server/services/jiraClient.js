// The ONLY code that talks to Jira Service Management.
// Every call has a 10-second limit and is never retried automatically.
//
// createRequest() classifies the result into exactly one of:
//   { outcome: 'success', key }                     ticket key returned
//   { outcome: 'failed', code, detail }             proof that nothing was created
//   { outcome: 'uncertain', detail }                we can't tell; never guess

const log = require('../lib/logger');

// Errors that happen before anything is sent: nothing can have been created.
const NOT_SENT_CODES = new Set([
  'ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED',
  'CERT_HAS_EXPIRED', 'DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'ERR_TLS_CERT_ALTNAME_INVALID',
  'CERT_NOT_YET_VALID', 'CERT_UNTRUSTED',
]);
const REJECTED_STATUSES = new Set([400, 401, 403, 404, 429]);
const ISSUE_KEY = /^[A-Z][A-Z0-9_]*-\d+$/;

function errorCode(err) {
  return err?.cause?.code || err?.code || err?.name || 'unknown';
}

function isTimeout(err) {
  return err?.name === 'TimeoutError' || err?.name === 'AbortError';
}

// Jira returns "2026-12-01T20:04:00.000+0000"; make it parseable.
function parseJiraTime(value) {
  if (typeof value !== 'string') return NaN;
  return Date.parse(value.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
}

function issueNumber(key) {
  return Number(String(key).split('-').pop());
}

function createJiraClient(jiraConfig) {
  const cfg = jiraConfig;
  let projectKey = null;

  function headers(withBody) {
    const auth = Buffer.from(`${cfg.email}:${cfg.apiToken}`).toString('base64');
    const h = { Authorization: `Basic ${auth}`, Accept: 'application/json' };
    if (withBody) h['Content-Type'] = 'application/json';
    return h;
  }

  // Sends one request and reads the JSON body, all within the time limit.
  async function call(method, urlPath, body) {
    const res = await fetch(`${cfg.baseUrl}${urlPath}`, {
      method,
      headers: headers(body !== undefined),
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(cfg.timeoutMs),
    });
    let json = null;
    try {
      json = await res.json();
    } catch (err) {
      if (isTimeout(err)) throw err;
      json = null;
    }
    return { status: res.status, json };
  }

  async function createRequest({ summary, description }) {
    let res;
    try {
      res = await call('POST', '/rest/servicedeskapi/request', {
        serviceDeskId: cfg.serviceDeskId,
        requestTypeId: cfg.requestTypeId,
        requestFieldValues: { summary, description },
      });
    } catch (err) {
      if (isTimeout(err)) return { outcome: 'uncertain', detail: 'timeout' };
      const code = errorCode(err);
      if (NOT_SENT_CODES.has(code)) return { outcome: 'failed', code: 'jira_unreachable', detail: code };
      return { outcome: 'uncertain', detail: code };
    }
    const { status, json } = res;
    const key = json && typeof json.issueKey === 'string' && ISSUE_KEY.test(json.issueKey) ? json.issueKey : null;
    if (status === 201 && key) return { outcome: 'success', key };
    if (status >= 200 && status < 300) return { outcome: 'uncertain', detail: `http_${status}_without_issue_key` };
    if (REJECTED_STATUSES.has(status)) {
      if (status === 401 || status === 403) log.warn('jira.rejected', { status, hint: 'check Jira credentials and agent access' });
      return { outcome: 'failed', code: 'jira_rejected', detail: `http_${status}` };
    }
    // 408, 5xx and any other status: we can't prove nothing was created.
    return { outcome: 'uncertain', detail: `http_${status}` };
  }

  async function getProjectKey() {
    if (projectKey) return projectKey;
    const res = await call('GET', `/rest/servicedeskapi/servicedesk/${encodeURIComponent(cfg.serviceDeskId)}`);
    if (res.status !== 200 || !res.json || typeof res.json.projectKey !== 'string') {
      throw new Error(`service desk lookup failed (http_${res.status})`);
    }
    projectKey = res.json.projectKey;
    return projectKey;
  }

  // Runs a JQL search. Returns { ok: true, issues: [{ key, summary, created }] } or { ok: false, error }.
  async function search(jql, maxResults) {
    try {
      const res = await call('POST', '/rest/api/3/search/jql', { jql, fields: ['summary', 'created'], maxResults });
      if (res.status !== 200 || !res.json || !Array.isArray(res.json.issues)) {
        return { ok: false, error: `http_${res.status}` };
      }
      const issues = res.json.issues.map((i) => ({
        key: i.key, summary: i.fields?.summary ?? '', created: i.fields?.created ?? null,
      }));
      if (issues.some((i) => typeof i.key !== 'string' || !ISSUE_KEY.test(i.key))) return { ok: false, error: 'unreadable_issue' };
      return { ok: true, issues };
    } catch (err) {
      return { ok: false, error: isTimeout(err) ? 'timeout' : errorCode(err) };
    }
  }

  // Searches for the exact conversation marker. Matches are sorted earliest first.
  async function searchMarker(conversationId, attemptStartedAt) {
    const marker = `MA-${conversationId}`;
    let key;
    try {
      key = await getProjectKey();
    } catch (err) {
      return { ok: false, error: isTimeout(err) ? 'timeout' : `project_lookup: ${err.message || errorCode(err)}` };
    }
    const since = new Date(Date.parse(attemptStartedAt) - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const jql = `project = "${key}" AND summary ~ "\\"${marker}\\"" AND created >= "${since}" ORDER BY created ASC`;
    const result = await search(jql, 10);
    if (!result.ok) return result;
    const matches = result.issues
      .filter((i) => typeof i.summary === 'string' && i.summary.includes(`[${marker}]`))
      .sort((a, b) => (parseJiraTime(a.created) - parseJiraTime(b.created)) || (issueNumber(a.key) - issueNumber(b.key)));
    return { ok: true, matches, projectKey: key };
  }

  // Direct read from Jira's database (not the search index). Used by the operator script.
  async function getIssue(key) {
    try {
      const res = await call('GET', `/rest/api/3/issue/${encodeURIComponent(key)}?fields=summary,created`);
      if (res.status === 404) return { status: 'not_found' };
      if (res.status === 200 && res.json && typeof res.json.fields?.summary === 'string') {
        return { status: 'found', key: res.json.key || key, summary: res.json.fields.summary, created: res.json.fields.created };
      }
      return { status: 'error', error: `http_${res.status}` };
    } catch (err) {
      return { status: 'error', error: isTimeout(err) ? 'timeout' : errorCode(err) };
    }
  }

  return { createRequest, getProjectKey, search, searchMarker, getIssue };
}

module.exports = { createJiraClient, parseJiraTime, issueNumber };
