exports.ok = (res, data, meta, status = 200) =>
  res.status(status).json({ success: true, data, ...(meta ? { meta } : {}) });

exports.created = (res, data) => exports.ok(res, data, undefined, 201);

exports.notImplemented = (res, name) =>
  res.status(501).json({
    success: false,
    error: { code: 'NOT_IMPLEMENTED', message: `${name} is not implemented yet` },
  });
