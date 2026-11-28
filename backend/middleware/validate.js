const ApiError = require('../utils/ApiError');

// validate({ body: zodSchema, query: zodSchema, params: zodSchema })
module.exports = (schemas) => (req, res, next) => {
  for (const key of ['body', 'query', 'params']) {
    if (!schemas[key]) continue;
    const result = schemas[key].safeParse(req[key]);
    if (!result.success) {
      return next(
        ApiError.badRequest(
          'Validation failed',
          result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
        ),
      );
    }
    if (key === 'body') {
      req.body = result.data;
    } else if (key === 'query') {
      // Express 5 defines req.query as a getter on the prototype that re-parses the URL on every access.
      // Shadow it on the request instance so coerced numbers/booleans/defaults persist in controllers.
      Object.defineProperty(req, 'query', {
        value: result.data,
        writable: true,
        enumerable: true,
        configurable: true,
      });
    } else {
      Object.assign(req[key], result.data);
    }
  }
  next();
};
