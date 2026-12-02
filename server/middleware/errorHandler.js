// Turns every error into the flat { error, message, details } shape.
// Unexpected errors become a generic 500: no stack traces, SQL, tokens or
// Jira bodies in the response. Details go to the server log only.

const express = require('express');
const { AppError } = require('../lib/errors');
const log = require('../lib/logger');

// JSON body parser with the 16 KB limit. Mounted per route, after requireAuth,
// so an unauthenticated request is refused before its body is read.
const jsonBody = express.json({ limit: '16kb' });

function notFoundRoute(req, res) {
  res.status(404).json({ error: 'not_found', message: 'Not found.' });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof AppError) {
    const body = { error: err.code, message: err.message };
    if (err.details !== undefined) body.details = err.details;
    return res.status(err.status).json(body);
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'payload_too_large', message: 'That message is too long.' });
  }
  if (err.type === 'entity.parse.failed' || err.type === 'encoding.unsupported' || err.type === 'charset.unsupported') {
    return res.status(400).json({ error: 'invalid_json', message: "The request couldn't be read." });
  }
  log.error('request.error', { method: req.method, path: req.path, error: err.message, stack: err.stack });
  return res.status(500).json({ error: 'internal_error', message: 'Something went wrong. Please try again.' });
}

module.exports = { errorHandler, notFoundRoute, jsonBody };
