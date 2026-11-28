const asyncHandler = require('../utils/asyncHandler');
const { ok, created } = require('../utils/response');
const svc = require('../services/conversation.service');

exports.list = asyncHandler(async (req, res) => ok(res, await svc.list(req)));
exports.create = asyncHandler(async (req, res) => created(res, await svc.create(req, req.body)));
exports.get = asyncHandler(async (req, res) => ok(res, await svc.get(req, req.params.id)));
exports.update = asyncHandler(async (req, res) => ok(res, await svc.update(req, req.params.id, req.body)));
exports.addParticipant = asyncHandler(async (req, res) => ok(res, await svc.addParticipant(req, req.params.id, req.body)));
exports.removeParticipant = asyncHandler(async (req, res) => ok(res, await svc.removeParticipant(req, req.params.id, req.params.userId)));
exports.listMessages = asyncHandler(async (req, res) => {
  const { items, nextCursor } = await svc.listMessages(req, req.params.id, req.query);
  ok(res, items, { nextCursor });
});
exports.sendMessage = asyncHandler(async (req, res) => created(res, await svc.sendMessage(req, req.params.id, req.body)));
exports.markRead = asyncHandler(async (req, res) => ok(res, await svc.markRead(req, req.params.id, req.body)));
