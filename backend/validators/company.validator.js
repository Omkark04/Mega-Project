const { z } = require('zod');
const { objectId } = require('./common');

const url = z.string().trim().max(200).refine((v) => v === '' || /^https?:\/\//i.test(v), 'Must start with http:// or https://');

exports.update = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  industry: z.string().trim().max(80).optional(),
  website: url.optional(),
  size: z.enum(['1-10', '11-50', '51-200', '201-500', '500+']).or(z.literal('')).optional(),
  timezone: z.string().trim().max(60).optional(),
  settings: z.object({ employeeCanEditTasks: z.boolean().optional() }).optional(),
}).strict();

exports.logoPresign = z.object({
  filename: z.string().trim().min(1).max(200),
  mimeType: z.string().trim().max(100),
  size: z.number().int().positive(),
});
exports.logoConfirm = z.object({ fileId: objectId });
exports.activity = z.object({
  before: objectId.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
