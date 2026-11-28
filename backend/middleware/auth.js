const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { verifyAccessToken } = require('../utils/tokens');
const User = require('../models/User');
const Company = require('../models/Company');

exports.authenticate = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw ApiError.unauthenticated();

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (e) {
    throw ApiError.unauthenticated(
      e.name === 'TokenExpiredError' ? 'Token expired' : 'Invalid token',
      e.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'UNAUTHENTICATED'
    );
  }

  const user = await User.findById(payload.sub);
  if (!user || user.deletedAt || user.tokenVersion !== payload.tokenVersion) throw ApiError.unauthenticated();
  if (!user.isActive) throw ApiError.forbidden('Account deactivated', 'ACCOUNT_DEACTIVATED');

  if (user.companyId) {
    const company = await Company.findById(user.companyId).select('status');
    if (!company || company.status !== 'active') throw ApiError.forbidden('Company suspended', 'COMPANY_SUSPENDED');
  }

  req.user = user;
  req.companyId = user.companyId || null;
  next();
});
