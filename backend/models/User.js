const { Schema, model } = require('mongoose');
const bcrypt = require('bcrypt');
const { ROLES } = require('../config/constants');

const userSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, select: false },
  role: { type: String, enum: Object.values(ROLES), default: ROLES.EMPLOYEE },
  companyId: { type: Schema.Types.ObjectId, ref: 'Company' },
  departmentId: { type: Schema.Types.ObjectId, ref: 'Department' },
  jobTitle: String,
  profileImage: { key: String, url: String },
  phone: String,
  timezone: String,
  isActive: { type: Boolean, default: true },
  isEmailVerified: { type: Boolean, default: false },
  tokenVersion: { type: Number, default: 0 },
  failedLoginCount: { type: Number, default: 0 },
  lockUntil: Date,
  lastLoginAt: Date,
  lastSeenAt: Date,
  googleId: { type: String, sparse: true, unique: true },
  notificationPrefs: {
    email: { type: Map, of: Boolean, default: {} },
    inApp: { type: Map, of: Boolean, default: {} },
  },
  deletedAt: Date,
}, { timestamps: true });

userSchema.index({ companyId: 1, role: 1 });
userSchema.index({ companyId: 1, departmentId: 1 });
userSchema.index({ companyId: 1, isActive: 1 });

userSchema.pre('save', async function hash() {
  if (!this.isModified('password') || !this.password) return;
  this.password = await bcrypt.hash(this.password, 12);
});

userSchema.methods.comparePassword = function compare(plain) {
  return bcrypt.compare(plain, this.password);
};

userSchema.methods.toJSON = function toJSON() {
  const o = this.toObject();
  delete o.password; delete o.tokenVersion; delete o.failedLoginCount; delete o.lockUntil;
  return o;
};

module.exports = model('User', userSchema);
