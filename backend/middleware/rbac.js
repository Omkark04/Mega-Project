const ApiError = require('../utils/ApiError');
const { can } = require('../utils/permissions');

// authorize('project:create') -> user's role must hold the permission.
exports.authorize = (...permissions) => (req, res, next) => {
  if (!req.user) return next(ApiError.unauthenticated());
  const allowed = permissions.some((p) => can(req.user.role, p));
  return allowed ? next() : next(ApiError.forbidden());
};

exports.requireRole = (...roles) => (req, res, next) =>
  req.user && roles.includes(req.user.role) ? next() : next(ApiError.forbidden());

// Tenant-bound routes must have a company (rejects super_admin without tenant).
exports.requireTenant = (req, res, next) =>
  req.companyId ? next() : next(ApiError.forbidden('Tenant context required'));
