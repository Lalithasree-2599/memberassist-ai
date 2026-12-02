// Builds the Express app. Used by index.js and by the automated tests.
//
// createApp({ config, now })
//   config  from config.js (loadConfig)
//   now     optional clock function returning a Date. Tests pass a
//           controllable clock for the rate limiter and escalation timing;
//           this is wiring, not an HTTP back door.

const express = require('express');
const cors = require('cors');
const { openDb } = require('./db/connection');
const { isValidJwtSecret, JWT_SECRET_MESSAGE } = require('./config');
const { createJiraClient } = require('./services/jiraClient');
const { createAuthRouter } = require('./routes/auth');
const { createMeRouter } = require('./routes/me');
const { createConversationsRouter } = require('./routes/conversations');
const { createEscalationsRouter } = require('./routes/escalations');
const { errorHandler, notFoundRoute } = require('./middleware/errorHandler');
const { isoTimestamp } = require('./lib/dates');

function createApp({ config, now = () => new Date() }) {
  if (!isValidJwtSecret(config.jwtSecret)) throw new Error(JWT_SECRET_MESSAGE);

  const db = openDb(config.dbPath);
  const jira = config.jira.configured ? createJiraClient(config.jira) : null;
  const ctx = { db, config, now, jira };

  const app = express();
  app.disable('x-powered-by');
  app.locals.ctx = ctx;
  app.locals.close = () => db.close();

  app.use(cors({
    origin: config.clientOrigin,
    methods: ['GET', 'POST'],
    allowedHeaders: ['Authorization', 'Content-Type'],
    exposedHeaders: ['Retry-After'],
  }));

  app.get('/health', (req, res) => {
    res.json({ status: 'ok', escalation_configured: config.jira.configured, time: isoTimestamp(now()) });
  });
  app.use('/auth', createAuthRouter(ctx));
  app.use('/me', createMeRouter(ctx));
  app.use('/conversations', createConversationsRouter(ctx));
  app.use('/conversations', createEscalationsRouter(ctx));

  app.use(notFoundRoute); // unknown routes, including /auth/signup
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
