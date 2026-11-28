const { z } = require('zod');

exports.update = z.object({
  body: z.string().trim().min(1, 'Message cannot be empty').max(4000),
});
