// Reads and checks every environment variable in one place.
// Values are never logged; only the NAMES of missing Jira settings are.

const path = require('node:path');

const JWT_SECRET_MESSAGE = 'JWT_SECRET is missing. Run `npm run setup` in the server folder.';
const JIRA_VARS = ['JIRA_BASE_URL', 'JIRA_EMAIL', 'JIRA_API_TOKEN', 'JIRA_SERVICE_DESK_ID', 'JIRA_REQUEST_TYPE_ID'];

function isValidJwtSecret(secret) {
  return typeof secret === 'string' && secret.length >= 32;
}

// https is required, except plain http for localhost / 127.0.0.1 (the stand-in Jira).
function isAllowedJiraUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:') return true;
    return url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1');
  } catch {
    return false;
  }
}

function readJira(env) {
  const value = (name) => (env[name] || '').trim();
  const missing = JIRA_VARS.filter((name) => !value(name));
  const problems = [];
  if (!missing.includes('JIRA_BASE_URL') && !isAllowedJiraUrl(value('JIRA_BASE_URL'))) {
    problems.push('JIRA_BASE_URL must use https (plain http is allowed only for localhost or 127.0.0.1)');
  }
  const configured = missing.length === 0 && problems.length === 0;
  return {
    configured,
    missing,
    problems,
    baseUrl: value('JIRA_BASE_URL').replace(/\/+$/, ''),
    email: value('JIRA_EMAIL'),
    apiToken: value('JIRA_API_TOKEN'),
    serviceDeskId: value('JIRA_SERVICE_DESK_ID'),
    requestTypeId: value('JIRA_REQUEST_TYPE_ID'),
    timeoutMs: 10000,
  };
}

function resolveDbPath(dbPath) {
  if (!dbPath) return path.join(__dirname, 'data.db');
  return path.isAbsolute(dbPath) ? dbPath : path.join(__dirname, dbPath);
}

function loadConfig(env = process.env) {
  return {
    jwtSecret: typeof env.JWT_SECRET === 'string' ? env.JWT_SECRET : '', // no fallback: checked by isValidJwtSecret
    port: Number(env.PORT) || 3001,
    dbPath: resolveDbPath(env.DB_PATH),
    clientOrigin: env.CLIENT_ORIGIN || 'http://localhost:5173',
    jira: readJira(env),
  };
}

module.exports = { loadConfig, isValidJwtSecret, isAllowedJiraUrl, resolveDbPath, JWT_SECRET_MESSAGE, JIRA_VARS };
