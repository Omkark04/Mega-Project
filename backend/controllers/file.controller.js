const asyncHandler = require('../utils/asyncHandler');
const { ok } = require('../utils/response');
const svc = require('../services/file.service');

exports.presign = asyncHandler(async (req, res) => ok(res, await svc.presign(req, req.body)));
exports.confirm = asyncHandler(async (req, res) => ok(res, await svc.confirm(req, req.params.id)));
exports.download = asyncHandler(async (req, res) => ok(res, await svc.download(req, req.params.id)));
exports.remove = asyncHandler(async (req, res) => ok(res, await svc.remove(req, req.params.id)));
