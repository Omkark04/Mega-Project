class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
  static badRequest(msg = 'Bad request', details) { return new ApiError(400, 'VALIDATION_ERROR', msg, details); }
  static unauthenticated(msg = 'Authentication required', code = 'UNAUTHENTICATED') { return new ApiError(401, code, msg); }
  static forbidden(msg = 'Insufficient permissions', code = 'FORBIDDEN') { return new ApiError(403, code, msg); }
  static notFound(msg = 'Resource not found') { return new ApiError(404, 'NOT_FOUND', msg); }
  static conflict(msg = 'Conflict') { return new ApiError(409, 'CONFLICT', msg); }
  static tooMany(msg = 'Too many requests') { return new ApiError(429, 'RATE_LIMITED', msg); }
}
module.exports = ApiError;
