const asyncHandler = require('../utils/asyncHandler');
const { ok } = require('../utils/response');
const svc = require('../services/company.service');

exports.getCompany = asyncHandler(async (req, res) => ok(res, await svc.get(req)));
exports.updateCompany = asyncHandler(async (req, res) => ok(res, await svc.update(req, req.body)));
exports.logoPresign = asyncHandler(async (req, res) => ok(res, await svc.logoPresign(req, req.body)));
exports.logoConfirm = asyncHandler(async (req, res) => ok(res, await svc.logoConfirm(req, req.body)));
exports.activity = asyncHandler(async (req, res) => {
  const { items, nextCursor } = await svc.activity(req, req.query);
  ok(res, items, { nextCursor });
});
