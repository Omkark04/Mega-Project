const { z } = require('zod');
const { objectId } = require('./common');
const { NOTIFICATION_TYPES } = require('../config/constants');

exports.list = z.object({
  before: objectId.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  unread: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  type: z.enum(NOTIFICATION_TYPES).optional(),
});

const channelMapSchema = z.record(z.enum(NOTIFICATION_TYPES), z.boolean()).optional();

exports.updatePreferences = z.object({
  email: channelMapSchema,
  inApp: channelMapSchema,
}).strict();
