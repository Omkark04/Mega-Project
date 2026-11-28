const { Schema, model } = require('mongoose');
const { TASK_STATUS, TASK_PRIORITY } = require('../config/constants');

const taskSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
  number: Number,
  title: { type: String, required: true, trim: true, maxlength: 200 },
  description: String,
  status: { type: String, enum: TASK_STATUS, default: 'todo' },
  position: { type: Number, default: 0 },
  priority: { type: String, enum: TASK_PRIORITY, default: 'medium' },
  assignees: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  reporterId: { type: Schema.Types.ObjectId, ref: 'User' },
  startDate: Date,
  dueDate: Date,
  estimateHours: Number,
  labels: [String],
  checklistCount: { total: { type: Number, default: 0 }, done: { type: Number, default: 0 } },
  commentCount: { type: Number, default: 0 },
  attachmentCount: { type: Number, default: 0 },
  completedAt: Date,
  aiGenerated: { type: Boolean, default: false },
  deletedAt: Date,
}, { timestamps: true });

taskSchema.index({ companyId: 1, projectId: 1, status: 1, position: 1 });
taskSchema.index({ companyId: 1, assignees: 1, status: 1 });
taskSchema.index({ companyId: 1, dueDate: 1, status: 1 });
taskSchema.index({ projectId: 1, number: 1 }, { unique: true, sparse: true });
taskSchema.index({ title: 'text', description: 'text' });
module.exports = model('Task', taskSchema);
