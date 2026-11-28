const asyncHandler = require('../utils/asyncHandler');
const { ok } = require('../utils/response');
const svc = require('../services/presence.service');

exports.online = asyncHandler(async (req, res) => ok(res, await svc.online(req)));
