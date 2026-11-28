const { Schema, model } = require('mongoose');

const departmentSchema = new Schema({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  name: { type: String, required: true, trim: true },
  description: String,
  headId: { type: Schema.Types.ObjectId, ref: 'User' },
  deletedAt: Date,
}, { timestamps: true });

departmentSchema.index({ companyId: 1, name: 1 }, { unique: true });
module.exports = model('Department', departmentSchema);
