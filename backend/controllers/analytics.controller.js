const asyncHandler = require('../utils/asyncHandler');
const { ok } = require('../utils/response');
const svc = require('../services/analytics.service');

exports.companyOverview = asyncHandler(async (req, res) => ok(res, await svc.companyOverview(req)));
exports.projectsByStatus = asyncHandler(async (req, res) => ok(res, await svc.projectsByStatus(req)));
exports.tasksByPriority = asyncHandler(async (req, res) => ok(res, await svc.tasksByPriority(req)));
exports.employeeProductivity = asyncHandler(async (req, res) => ok(res, await svc.employeeProductivity(req, req.query)));
exports.monthlyCompletion = asyncHandler(async (req, res) => ok(res, await svc.monthlyCompletion(req, req.query)));
exports.departmentPerformance = asyncHandler(async (req, res) => ok(res, await svc.departmentPerformance(req)));
exports.managerOverview = asyncHandler(async (req, res) => ok(res, await svc.managerOverview(req)));
exports.me = asyncHandler(async (req, res) => ok(res, await svc.me(req)));
exports.platform = asyncHandler(async (req, res) => ok(res, await svc.platform(req)));
