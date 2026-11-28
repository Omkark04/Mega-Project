const asyncHandler = require('../utils/asyncHandler');
const { ok, created } = require('../utils/response');
const svc = require('../services/employee.service');

exports.list = asyncHandler(async (req, res) => {
  const { items, meta } = await svc.list(req, req.query);
  ok(res, items, meta);
});
exports.create = asyncHandler(async (req, res) => created(res, await svc.create(req, req.body)));
exports.get = asyncHandler(async (req, res) => ok(res, await svc.get(req, req.params.id)));
exports.update = asyncHandler(async (req, res) => ok(res, await svc.update(req, req.params.id, req.body)));
exports.remove = asyncHandler(async (req, res) => ok(res, await svc.remove(req, req.params.id, req.query)));
