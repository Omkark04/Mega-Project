const { z } = require('zod');
const { objectId } = require('./common');
const { PROJECT_STATUS } = require('../config/constants');

const dateOpt = z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).or(z.literal('')).or(z.null()).optional();
const budgetSchema = z.object({
  amount: z.coerce.number().min(0),
  currency: z.string().trim().min(1).max(10).default('USD'),
}).optional();

exports.list = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24),
  status: z.enum(PROJECT_STATUS).optional(),
  managerId: objectId.optional(),
  departmentId: objectId.optional(),
  q: z.string().trim().max(100).optional(),
});

exports.create = z.object({
  name: z.string().trim().min(2, 'Project name is required').max(140),
  key: z.string().trim().regex(/^[A-Za-z0-9]{2,8}$/, 'Key must be 2-8 letters/numbers').optional(),
  description: z.string().trim().max(2000).optional(),
  managerId: objectId.optional(),
  departmentId: objectId.or(z.literal('')).optional(),
  startDate: dateOpt,
  deadline: dateOpt,
  budget: budgetSchema,
  status: z.enum(PROJECT_STATUS).optional(),
  members: z.array(z.object({ userId: objectId, projectRole: z.string().trim().max(80).optional() })).optional(),
});

exports.update = z.object({
  name: z.string().trim().min(2).max(140).optional(),
  description: z.string().trim().max(2000).optional(),
  departmentId: objectId.or(z.literal('')).or(z.null()).optional(),
  startDate: dateOpt,
  deadline: dateOpt,
  budget: budgetSchema,
  status: z.enum(PROJECT_STATUS).optional(),
}).strict();

exports.assignManager = z.object({ managerId: objectId });
exports.setStatus = z.object({ status: z.enum(PROJECT_STATUS) });
exports.addMember = z.object({ userId: objectId, projectRole: z.string().trim().max(80).optional() });
exports.removeMemberParams = z.object({ id: objectId, userId: objectId });
exports.activity = z.object({
  before: objectId.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
