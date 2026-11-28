const asyncHandler = require('../utils/asyncHandler');
const { ok, created } = require('../utils/response');
const svc = require('../services/comment.service');

exports.list = asyncHandler(async (req, res) => ok(res, await svc.list(req, req.params.id)));
exports.create = asyncHandler(async (req, res) => created(res, await svc.create(req, req.params.id, req.body)));
exports.update = asyncHandler(async (req, res) => ok(res, await svc.update(req, req.params.id, req.body)));
exports.remove = asyncHandler(async (req, res) => ok(res, await svc.remove(req, req.params.id)));
