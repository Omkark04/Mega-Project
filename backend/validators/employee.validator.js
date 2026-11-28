const { z } = require('zod');
const { email, password, objectId } = require('./common');
const { ROLES } = require('../config/constants');

const assignableRoles = [ROLES.COMPANY_ADMIN, ROLES.PROJECT_MANAGER, ROLES.EMPLOYEE];

exports.list = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  role: z.enum(assignableRoles).optional(),
  departmentId: objectId.optional(),
  isActive: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  q: z.string().trim().max(100).optional(),
});

exports.create = z.object({
  name: z.string().trim().min(2, 'Full name is required').max(100),
  email,
  password,
  role: z.enum(assignableRoles).default(ROLES.EMPLOYEE),
  departmentId: objectId.or(z.literal('')).optional(),
  jobTitle: z.string().trim().max(100).optional(),
});

exports.update = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  role: z.enum(assignableRoles).optional(),
  departmentId: objectId.or(z.literal('')).or(z.null()).optional(),
  jobTitle: z.string().trim().max(100).optional(),
  isActive: z.boolean().optional(),
}).strict();

exports.remove = z.object({ reassignTo: objectId.optional() });
