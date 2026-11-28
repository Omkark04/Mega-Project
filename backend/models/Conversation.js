const { Schema, model } = require('mongoose');
const { CONVERSATION_TYPES } = require('../config/constants');

const participantSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  role: { type: String, enum: ['admin', 'member'], default: 'member' },
  joinedAt: { type: Date, default: Date.now },
  lastReadMessageId: { type: Schema.Types.ObjectId },
  lastReadAt: Date,
  muted: { type: Boolean, default: false },
}, { _id: false });

const conversationSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  type: { type: String, enum: CONVERSATION_TYPES, required: true },
  name: String,
  projectId: { type: Schema.Types.ObjectId, ref: 'Project' },
  participants: [participantSchema],
  directKey: String,
  lastMessage: { messageId: Schema.Types.ObjectId, senderId: Schema.Types.ObjectId, preview: String, at: Date },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

conversationSchema.index({ companyId: 1, 'participants.userId': 1, 'lastMessage.at': -1 });
conversationSchema.index({ directKey: 1 }, { unique: true, sparse: true });
conversationSchema.index({ projectId: 1 }, { unique: true, sparse: true });
module.exports = model('Conversation', conversationSchema);
