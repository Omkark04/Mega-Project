const { Schema, model } = require('mongoose');

const aiUsageLogSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  feature: { type: String, enum: ['task_generator', 'project_summary', 'task_description'], required: true },
  model: String,
  inputTokens: Number,
  outputTokens: Number,
  latencyMs: Number,
  status: { type: String, enum: ['success', 'error'], default: 'success' },
}, { timestamps: { createdAt: true, updatedAt: false } });

aiUsageLogSchema.index({ companyId: 1, createdAt: -1 });
aiUsageLogSchema.index({ userId: 1, createdAt: -1 });
module.exports = model('AiUsageLog', aiUsageLogSchema);
