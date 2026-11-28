const { Schema, model } = require('mongoose');

// Append-only audit/activity trail.
const activityLogSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  actorId: { type: Schema.Types.ObjectId, ref: 'User' },
  action: { type: String, required: true },
  entity: { type: { type: String }, id: Schema.Types.ObjectId, projectId: Schema.Types.ObjectId },
  changes: [{ _id: false, field: String, from: Schema.Types.Mixed, to: Schema.Types.Mixed }],
  metadata: Schema.Types.Mixed,
}, { timestamps: { createdAt: true, updatedAt: false } });

activityLogSchema.index({ companyId: 1, createdAt: -1 });
activityLogSchema.index({ companyId: 1, 'entity.type': 1, 'entity.id': 1, createdAt: -1 });
activityLogSchema.index({ companyId: 1, actorId: 1, createdAt: -1 });
module.exports = model('ActivityLog', activityLogSchema);
