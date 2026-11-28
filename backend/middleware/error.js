const { ZodError } = require('zod');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');

exports.notFound = (req, res, next) => next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`));

// eslint-disable-next-line no-unused-vars
exports.errorHandler = (err, req, res, next) => {
  let e = err;
  if (err instanceof ZodError) e = ApiError.badRequest('Validation failed', err.issues);
  else if (err.name === 'ValidationError' && err.errors) e = ApiError.badRequest('Validation failed', Object.values(err.errors).map((x) => ({ path: x.path, message: x.message })));
  else if (err.name === 'CastError') e = ApiError.notFound();
  else if (err.code === 11000) e = ApiError.conflict('Duplicate value');
  else if (!(err instanceof ApiError)) e = new ApiError(500, 'INTERNAL_ERROR', 'Something went wrong');

  if (e.status >= 500) logger.error({ err, reqId: req.id }, 'Unhandled error');

  res.status(e.status).json({
    success: false,
    error: { code: e.code, message: e.message, ...(e.details ? { details: e.details } : {}), requestId: req.id },
  });
};
