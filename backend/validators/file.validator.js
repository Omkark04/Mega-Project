const { z } = require('zod');
const { objectId } = require('./common');

exports.presign = z.object({
  filename: z.string().trim().min(1).max(200),
  mimeType: z.string().trim().min(1).max(150),
  size: z.number().int().positive(),
  context: z.object({
    type: z.enum(['task', 'project', 'comment', 'message', 'conversation']),
    id: objectId,
  }),
});
