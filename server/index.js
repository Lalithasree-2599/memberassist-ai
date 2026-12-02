// Starts the MemberAssist API.  Run: npm start  (http://localhost:3001)

const path = require('node:path');
require('dotenv').config({ path: process.env.DOTENV_PATH || path.join(__dirname, '.env'), quiet: true });

const { loadConfig, isValidJwtSecret, JWT_SECRET_MESSAGE } = require('./config');
const log = require('./lib/logger');

const config = loadConfig(process.env);
if (!isValidJwtSecret(config.jwtSecret)) {
  console.error(JWT_SECRET_MESSAGE);
  process.exit(1);
}

const { createApp } = require('./app');
const app = createApp({ config });

// Startup configuration: names of missing settings only, never values.
if (config.jira.configured) {
  log.info('startup.escalation', { configured: true });
} else {
  log.warn('startup.escalation', { configured: false, missing: config.jira.missing, problems: config.jira.problems });
}
const users = app.locals.ctx.db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
if (users === 0) log.warn('startup.no_demo_accounts', { hint: 'Run `npm run seed` to create the demo data.' });

app.listen(config.port, () => {
  log.info('startup.listening', { url: `http://localhost:${config.port}`, client_origin: config.clientOrigin, db: config.dbPath });
});
