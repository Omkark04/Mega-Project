const { Schema, model } = require('mongoose');
const { PROJECT_STATUS } = require('../config/constants');

const projectSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  name: { type: String, required: true, trim: true },
  key: { type: String, required: true, uppercase: true, trim: true },
  description: String,
  managerId: { type: Schema.Types.ObjectId, ref: 'User' },
  departmentId: { type: Schema.Types.ObjectId, ref: 'Department' },
  startDate: Date,
  deadline: Date,
  budget: { amount: Number, currency: { type: String, default: 'USD' } },
  status: { type: String, enum: PROJECT_STATUS, default: 'planning' },
  progress: { type: Number, min: 0, max: 100, default: 0 },
  taskCounts: {
    total: { type: Number, default: 0 }, todo: { type: Number, default: 0 },
    inProgress: { type: Number, default: 0 }, inReview: { type: Number, default: 0 },
    completed: { type: Number, default: 0 }, overdue: { type: Number, default: 0 },
  },
  taskSeq: { type: Number, default: 0 },
  conversationId: { type: Schema.Types.ObjectId, ref: 'Conversation' },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  completedAt: Date,
  deletedAt: Date,
}, { timestamps: true });

projectSchema.pre('validate', function check() {
  if (this.startDate && this.deadline && this.deadline < this.startDate) {
    throw new Error('deadline must be on or after startDate');
  }
});

projectSchema.index({ companyId: 1, status: 1 });
projectSchema.index({ companyId: 1, managerId: 1 });
projectSchema.index({ companyId: 1, key: 1 }, { unique: true });
projectSchema.index({ companyId: 1, deadline: 1 });
projectSchema.index({ name: 'text', description: 'text' });
module.exports = model('Project', projectSchema);
