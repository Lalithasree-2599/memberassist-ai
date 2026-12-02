const crypto = require('node:crypto');

// 12-character random URL-safe ID, e.g. "c8Fz2KqP0wLm" (9 random bytes).
function newId() {
  return crypto.randomBytes(9).toString('base64url');
}

const ID_PATTERN = /^[A-Za-z0-9_-]{12}$/;

function isValidId(value) {
  return typeof value === 'string' && ID_PATTERN.test(value);
}

module.exports = { newId, isValidId };
