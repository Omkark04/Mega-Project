const asyncHandler = require('../utils/asyncHandler');
const { ok, created } = require('../utils/response');
const cookies = require('../utils/cookies');
const svc = require('../services/auth.service');

const meta = (req) => ({ userAgent: req.headers['user-agent'], ip: req.ip });

const sessionResponse = (res, result) => {
  cookies.setRefreshCookie(res, result.refreshToken);
  return ok(res, { accessToken: result.accessToken, ...result.profile });
};

exports.register = asyncHandler(async (req, res) => created(res, await svc.register(req.body)));

exports.verifyEmail = asyncHandler(async (req, res) => ok(res, await svc.verifyEmail(req.body.token)));

exports.resendVerification = asyncHandler(async (req, res) => ok(res, await svc.resendVerification(req.body.email)));

exports.login = asyncHandler(async (req, res) => sessionResponse(res, await svc.login(req.body, meta(req))));

exports.refresh = asyncHandler(async (req, res) => {
  try {
    sessionResponse(res, await svc.refresh(cookies.getRefreshCookie(req), meta(req)));
  } catch (err) {
    cookies.clearRefreshCookie(res);
    throw err;
  }
});

exports.logout = asyncHandler(async (req, res) => {
  await svc.logout(cookies.getRefreshCookie(req));
  cookies.clearRefreshCookie(res);
  ok(res, { loggedOut: true });
});

exports.logoutAll = asyncHandler(async (req, res) => {
  await svc.logoutAll(req.user);
  cookies.clearRefreshCookie(res);
  ok(res, { loggedOut: true });
});

exports.forgotPassword = asyncHandler(async (req, res) => ok(res, await svc.forgotPassword(req.body.email)));

exports.resetPassword = asyncHandler(async (req, res) => ok(res, await svc.resetPassword(req.body)));

exports.changePassword = asyncHandler(async (req, res) =>
  sessionResponse(res, await svc.changePassword(req.user, req.body, meta(req))));

exports.acceptInvite = asyncHandler(async (req, res) => ok(res, await svc.acceptInvite(req.body)));

exports.getInvite = asyncHandler(async (req, res) => ok(res, await svc.getInvite(req.params.token)));

exports.me = asyncHandler(async (req, res) => ok(res, await svc.getMe(req.user)));

exports.updateMe = asyncHandler(async (req, res) => ok(res, await svc.updateMe(req.user, req.body)));
