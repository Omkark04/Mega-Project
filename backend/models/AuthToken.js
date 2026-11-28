const { Schema, model } = require('mongoose');

const authTokenSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, enum: ['email_verify', 'password_reset', 'refresh'], required: true },
  tokenHash: { type: String, required: true, index: true },
  familyId: String,
  expiresAt: { type: Date, required: true },
  usedAt: Date,
  revokedAt: Date,
  userAgent: String,
  ip: String,
}, { timestamps: true });

authTokenSchema.index({ userId: 1, type: 1 });
authTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
module.exports = model('AuthToken', authTokenSchema);
