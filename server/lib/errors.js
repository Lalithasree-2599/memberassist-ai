// One small error type. Services throw it; middleware/errorHandler.js turns it
// into the standard { error, message, details } response.
class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const notFound = (message = 'Conversation not found.') => new AppError(404, 'not_found', message);

const validationFailed = (message, fields) =>
  new AppError(400, 'validation_failed', message, { fields });

module.exports = { AppError, notFound, validationFailed };
