const { Schema, model } = require('mongoose');

const subtaskSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  taskId: { type: Schema.Types.ObjectId, ref: 'Task', required: true },
  title: { type: String, required: true, trim: true },
  isDone: { type: Boolean, default: false },
  assigneeId: { type: Schema.Types.ObjectId, ref: 'User' },
  order: { type: Number, default: 0 },
  completedAt: Date,
}, { timestamps: true });

subtaskSchema.index({ taskId: 1, order: 1 });
module.exports = model('Subtask', subtaskSchema);
