const { z } = require('zod');
const { objectId } = require('./common');

const nullableId = objectId.or(z.literal('')).or(z.null());

exports.create = z.object({
  name: z.string().trim().min(2, 'Name is required').max(80),
  description: z.string().trim().max(300).optional(),
  headId: objectId.optional(),
});
exports.update = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(300).optional(),
  headId: nullableId.optional(),
}).strict();
exports.remove = z.object({ reassignTo: objectId.optional() });
