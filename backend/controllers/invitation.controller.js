const asyncHandler = require('../utils/asyncHandler');
const { ok, created } = require('../utils/response');
const svc = require('../services/invitation.service');

exports.list = asyncHandler(async (req, res) => ok(res, await svc.list(req, req.query)));
exports.create = asyncHandler(async (req, res) => created(res, await svc.create(req, req.body)));
exports.resend = asyncHandler(async (req, res) => ok(res, await svc.resend(req, req.params.id)));
exports.revoke = asyncHandler(async (req, res) => ok(res, await svc.revoke(req, req.params.id)));
