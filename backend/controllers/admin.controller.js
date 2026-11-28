const asyncHandler = require('../utils/asyncHandler');
const { ok, created } = require('../utils/response');
const svc = require('../services/admin.service');

exports.listCompanies = asyncHandler(async (req, res) => {
  const { items, meta } = await svc.listCompanies(req.query);
  ok(res, items, meta);
});
exports.createCompany = asyncHandler(async (req, res) => created(res, await svc.createCompany(req, req.body)));
exports.getCompany = asyncHandler(async (req, res) => ok(res, await svc.getCompany(req.params.id)));
exports.setCompanyStatus = asyncHandler(async (req, res) => ok(res, await svc.setCompanyStatus(req.params.id, req.body)));
exports.deleteCompany = asyncHandler(async (req, res) => ok(res, await svc.deleteCompany(req.params.id)));
exports.platformStats = asyncHandler(async (req, res) => ok(res, await svc.platformStats()));
