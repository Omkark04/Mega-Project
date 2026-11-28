const { z } = require('zod');
const { objectId } = require('./common');

exports.create = z.object({
  type: z.enum(['direct', 'group']),
  participantIds: z.array(objectId).min(1).max(200),
  name: z.string().trim().min(2).max(120).optional(),
});

exports.update = z.object({
  name: z.string().trim().min(2, 'Group name is required').max(120),
});

exports.addParticipant = z.object({ userId: objectId });
exports.removeParticipantParams = z.object({ id: objectId, userId: objectId });

exports.listMessages = z.object({
  before: objectId.optional(),
  after: objectId.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(40),
});

exports.sendMessage = z.object({
  body: z.string().trim().max(4000).optional(),
  attachmentIds: z.array(objectId).max(10).optional(),
  replyTo: objectId.optional(),
  clientMessageId: z.string().trim().max(100).optional(),
});

exports.markRead = z.object({
  lastReadMessageId: objectId.optional(),
});
