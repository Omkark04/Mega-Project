const { z } = require('zod');

const dateOpt = z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional();

exports.productivity = z.object({
  from: dateOpt,
  to: dateOpt,
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

exports.monthly = z.object({
  months: z.coerce.number().int().min(3).max(24).default(6),
});
