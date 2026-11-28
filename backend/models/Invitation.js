const { Schema, model } = require('mongoose');

const invitationSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  name: { type: String, trim: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  role: { type: String, enum: ['company_admin', 'project_manager', 'employee'], default: 'employee' },
  departmentId: { type: Schema.Types.ObjectId, ref: 'Department' },
  jobTitle: String,
  invitedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  tokenHash: { type: String, required: true, unique: true },
  status: { type: String, enum: ['pending', 'accepted', 'revoked', 'expired'], default: 'pending' },
  expiresAt: { type: Date, required: true },
  acceptedAt: Date,
}, { timestamps: true });

invitationSchema.index({ companyId: 1, email: 1, status: 1 });
invitationSchema.index({ expiresAt: 1 });
module.exports = model('Invitation', invitationSchema);
