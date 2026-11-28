const { Schema, model } = require('mongoose');

const messageSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  conversationId: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true },
  senderId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, enum: ['text', 'file', 'system'], default: 'text' },
  body: { type: String, maxlength: 4000 },
  attachments: [{ type: Schema.Types.ObjectId, ref: 'Attachment' }],
  replyTo: { type: Schema.Types.ObjectId, ref: 'Message' },
  deliveredTo: [{ type: Schema.Types.ObjectId }],
  readBy: [{ _id: false, userId: Schema.Types.ObjectId, at: Date }],
  clientMessageId: String,
  editedAt: Date,
  deletedAt: Date,
}, { timestamps: true });

messageSchema.index({ conversationId: 1, _id: -1 });
messageSchema.index({ conversationId: 1, senderId: 1, clientMessageId: 1 }, { unique: true, sparse: true });
module.exports = model('Message', messageSchema);
