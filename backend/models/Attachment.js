const { Schema, model } = require('mongoose');

const attachmentSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  uploaderId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  context: {
    type: { type: String, enum: ['task', 'comment', 'message', 'conversation', 'project', 'company', 'user'], required: true },
    id: { type: Schema.Types.ObjectId },
  },
  key: { type: String, required: true },
  originalName: String,
  mimeType: String,
  size: Number,
  checksum: String,
  status: { type: String, enum: ['pending', 'ready', 'deleted'], default: 'pending' },
  deletedAt: Date,
}, { timestamps: true });

attachmentSchema.index({ companyId: 1, 'context.type': 1, 'context.id': 1 });
attachmentSchema.index({ status: 1, createdAt: 1 });
module.exports = model('Attachment', attachmentSchema);
