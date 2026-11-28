const { Schema, model } = require('mongoose');

const commentSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
  taskId: { type: Schema.Types.ObjectId, ref: 'Task', required: true },
  authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  body: { type: String, required: true, maxlength: 5000 },
  mentions: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  attachments: [{ type: Schema.Types.ObjectId, ref: 'Attachment' }],
  editedAt: Date,
  deletedAt: Date,
}, { timestamps: true });

commentSchema.index({ taskId: 1, createdAt: 1 });
module.exports = model('Comment', commentSchema);
