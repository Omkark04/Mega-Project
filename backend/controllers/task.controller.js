const asyncHandler = require('../utils/asyncHandler');
const { ok, created } = require('../utils/response');
const svc = require('../services/task.service');

exports.list = asyncHandler(async (req, res) => ok(res, await svc.list(req, req.params.projectId, req.query)));
exports.mine = asyncHandler(async (req, res) => ok(res, await svc.mine(req, req.query)));
exports.get = asyncHandler(async (req, res) => ok(res, await svc.get(req, req.params.id)));
exports.create = asyncHandler(async (req, res) => created(res, await svc.create(req, req.params.projectId, req.body)));
exports.bulkCreate = asyncHandler(async (req, res) => created(res, await svc.bulkCreate(req, req.params.projectId, req.body)));
exports.update = asyncHandler(async (req, res) => ok(res, await svc.update(req, req.params.id, req.body)));
exports.move = asyncHandler(async (req, res) => ok(res, await svc.move(req, req.params.id, req.body)));
exports.assign = asyncHandler(async (req, res) => ok(res, await svc.assign(req, req.params.id, req.body)));
exports.remove = asyncHandler(async (req, res) => ok(res, await svc.remove(req, req.params.id)));
exports.activity = asyncHandler(async (req, res) => ok(res, await svc.activity(req, req.params.id)));
exports.attachments = asyncHandler(async (req, res) => ok(res, await svc.attachments(req, req.params.id)));
