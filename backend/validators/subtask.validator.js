const { z } = require('zod');
const { objectId } = require('./common');

exports.create = z.object({
  title: z.string().trim().min(1, 'Subtask title is required').max(200),
  assigneeId: objectId.optional(),
});

exports.update = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  isDone: z.boolean().optional(),
  assigneeId: objectId.or(z.literal('')).or(z.null()).optional(),
}).strict();
