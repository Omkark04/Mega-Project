const { z } = require('zod');
const { objectId } = require('./common');

exports.create = z.object({
  body: z.string().trim().min(1, 'Comment cannot be empty').max(5000),
  mentions: z.array(objectId).max(25).optional(),
});

exports.update = z.object({
  body: z.string().trim().min(1, 'Comment cannot be empty').max(5000),
});
