const asyncHandler = require('../utils/asyncHandler');
const { ok } = require('../utils/response');
const svc = require('../services/notification.service');

exports.list = asyncHandler(async (req, res) => {
  const { items, meta } = await svc.list(req, req.query);
  ok(res, items, meta);
});
exports.unreadCount = asyncHandler(async (req, res) => ok(res, await svc.unreadCount(req)));
exports.readAll = asyncHandler(async (req, res) => ok(res, await svc.readAll(req)));
exports.getPreferences = asyncHandler(async (req, res) => ok(res, await svc.getPreferences(req)));
exports.updatePreferences = asyncHandler(async (req, res) => ok(res, await svc.updatePreferences(req, req.body)));
exports.markRead = asyncHandler(async (req, res) => ok(res, await svc.markRead(req, req.params.id)));
