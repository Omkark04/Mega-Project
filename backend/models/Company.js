const { Schema, model } = require('mongoose');

const companySchema = new Schema({
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true, unique: true, lowercase: true },
  logo: { key: String, url: String },
  industry: String,
  website: String,
  size: { type: String, enum: ['1-10', '11-50', '51-200', '201-500', '500+'] },
  timezone: { type: String, default: 'UTC' },
  ownerId: { type: Schema.Types.ObjectId, ref: 'User' },
  status: { type: String, enum: ['active', 'suspended', 'deleted'], default: 'active' },
  plan: { type: String, enum: ['free', 'pro', 'enterprise'], default: 'free' },
  settings: { employeeCanEditTasks: { type: Boolean, default: false } },
  storage: {
    usedBytes: { type: Number, default: 0 },
    quotaBytes: { type: Number, default: 5 * 1024 * 1024 * 1024 },
  },
  deletedAt: Date,
}, { timestamps: true });

companySchema.index({ status: 1 });
module.exports = model('Company', companySchema);
