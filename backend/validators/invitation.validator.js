const { z } = require('zod');
const { email, password, objectId } = require('./common');
const { ROLES } = require('../config/constants');

exports.list = z.object({ status: z.enum(['pending', 'accepted', 'revoked', 'expired']).optional() });
exports.create = z.object({
  name: z.string().trim().min(2, 'Employee name is required').max(100).optional(),
  email,
  password: password.or(z.literal('')).optional(),
  role: z.enum([ROLES.COMPANY_ADMIN, ROLES.PROJECT_MANAGER, ROLES.EMPLOYEE]).default(ROLES.EMPLOYEE),
  departmentId: objectId.or(z.literal('')).optional(),
  jobTitle: z.string().trim().max(100).optional(),
});
