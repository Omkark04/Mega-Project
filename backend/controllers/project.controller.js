const asyncHandler = require('../utils/asyncHandler');
const { ok, created } = require('../utils/response');
const svc = require('../services/project.service');

exports.list = asyncHandler(async (req, res) => {
  const { items, meta } = await svc.list(req, req.query);
  ok(res, items, meta);
});
exports.create = asyncHandler(async (req, res) => created(res, await svc.create(req, req.body)));
exports.get = asyncHandler(async (req, res) => ok(res, await svc.get(req, req.params.id)));
exports.update = asyncHandler(async (req, res) => ok(res, await svc.update(req, req.params.id, req.body)));
exports.assignManager = asyncHandler(async (req, res) => ok(res, await svc.assignManager(req, req.params.id, req.body)));
exports.setStatus = asyncHandler(async (req, res) => ok(res, await svc.setStatus(req, req.params.id, req.body)));
exports.remove = asyncHandler(async (req, res) => ok(res, await svc.remove(req, req.params.id)));
exports.listMembers = asyncHandler(async (req, res) => ok(res, await svc.listMembers(req, req.params.id)));
exports.addMember = asyncHandler(async (req, res) => created(res, await svc.addMember(req, req.params.id, req.body)));
exports.removeMember = asyncHandler(async (req, res) => ok(res, await svc.removeMember(req, req.params.id, req.params.userId)));
exports.activity = asyncHandler(async (req, res) => {
  const { items, nextCursor } = await svc.activity(req, req.params.id, req.query);
  ok(res, items, { nextCursor });
});
exports.summaryStats = asyncHandler(async (req, res) => ok(res, await svc.summaryStats(req, req.params.id)));
