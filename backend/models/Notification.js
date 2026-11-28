const { Schema, model } = require('mongoose');
const { NOTIFICATION_TYPES } = require('../config/constants');

const notificationSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, enum: NOTIFICATION_TYPES, required: true },
  title: String,
  body: String,
  entity: { type: { type: String }, id: Schema.Types.ObjectId, projectId: Schema.Types.ObjectId },
  actorId: { type: Schema.Types.ObjectId, ref: 'User' },
  isRead: { type: Boolean, default: false },
  readAt: Date,
  dedupeKey: String,
  emailSent: { type: Boolean, default: false },
}, { timestamps: true });

notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, dedupeKey: 1 }, { unique: true, sparse: true });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 180 });
module.exports = model('Notification', notificationSchema);
