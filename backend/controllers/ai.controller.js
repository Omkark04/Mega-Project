const asyncHandler = require('../utils/asyncHandler');
const { ok } = require('../utils/response');
const svc = require('../services/ai.service');

exports.generateTasks = asyncHandler(async (req, res) => ok(res, await svc.generateTasks(req, req.body)));
exports.taskDescription = asyncHandler(async (req, res) => ok(res, await svc.taskDescription(req, req.body)));
exports.projectSummary = asyncHandler(async (req, res) => ok(res, await svc.projectSummary(req, req.params.projectId)));
