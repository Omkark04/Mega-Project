const { z } = require('zod');

exports.objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
exports.idParam = z.object({ id: exports.objectId });

exports.email = z.string().trim().toLowerCase().email('Enter a valid email').max(254);

exports.password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128)
  .regex(/[A-Z]/, 'Include an uppercase letter')
  .regex(/[a-z]/, 'Include a lowercase letter')
  .regex(/[0-9]/, 'Include a number');
