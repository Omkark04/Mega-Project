const { z } = require('zod');
const { objectId } = require('./common');
const { TASK_STATUS, TASK_PRIORITY } = require('../config/constants');

const dateOpt = z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).or(z.literal('')).or(z.null()).optional();

exports.projectParam = z.object({ projectId: objectId });

exports.list = z.object({
  status: z.enum(TASK_STATUS).optional(),
  assignee: objectId.optional(),
  priority: z.enum(TASK_PRIORITY).optional(),
  label: z.string().trim().max(40).optional(),
  overdue: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  q: z.string().trim().max(100).optional(),
});

exports.create = z.object({
  title: z.string().trim().min(2, 'Title is required').max(200),
  description: z.string().trim().max(10000).optional(),
  status: z.enum(TASK_STATUS).optional(),
  priority: z.enum(TASK_PRIORITY).optional(),
  assignees: z.array(objectId).max(20).optional(),
  startDate: dateOpt,
  dueDate: dateOpt,
  estimateHours: z.coerce.number().min(0).max(10000).optional(),
  labels: z.array(z.string().trim().min(1).max(30)).max(15).optional(),
  aiGenerated: z.boolean().optional(),
});

exports.bulkCreate = z.object({
  tasks: z.array(exports.create).min(1).max(50),
});

exports.update = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().max(10000).optional(),
  status: z.enum(TASK_STATUS).optional(),
  priority: z.enum(TASK_PRIORITY).optional(),
  assignees: z.array(objectId).max(20).optional(),
  startDate: dateOpt,
  dueDate: dateOpt,
  estimateHours: z.coerce.number().min(0).max(10000).nullable().optional(),
  labels: z.array(z.string().trim().min(1).max(30)).max(15).optional(),
}).strict();

exports.move = z.object({
  status: z.enum(TASK_STATUS),
  beforeId: objectId.nullable().optional(),
  afterId: objectId.nullable().optional(),
});

exports.assign = z.object({ assignees: z.array(objectId).max(20) });
