const Department = require('../models/Department');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { scoped } = require('../utils/tenant');
const activity = require('./activity.service');

async function assertUserInCompany(req, userId, label = 'User') {
  if (!userId) return;
  const user = await scoped(User, req).findOne({ _id: userId, isActive: true, deletedAt: null });
  if (!user) throw ApiError.badRequest(`${label} not found in your company`);
}

exports.list = async (req) => {
  const departments = await scoped(Department, req).find().sort({ name: 1 }).populate('headId', 'name email profileImage').lean();
  const counts = await scoped(User, req).aggregate([
    { $match: { departmentId: { $ne: null }, deletedAt: null } },
    { $group: { _id: '$departmentId', count: { $sum: 1 } } },
  ]);
  const byId = Object.fromEntries(counts.map((c) => [String(c._id), c.count]));
  return departments.map((d) => ({ ...d, head: d.headId, headId: d.headId && d.headId._id, employeeCount: byId[String(d._id)] || 0 }));
};

exports.create = async (req, { name, description, headId }) => {
  if (await scoped(Department, req).findOne({ name })) throw ApiError.conflict('A department with this name already exists');
  await assertUserInCompany(req, headId, 'Department head');
  const dept = await scoped(Department, req).create({ name, description, headId });
  activity.log({ companyId: req.companyId, actorId: req.user._id, action: 'department.created', entity: { type: 'department', id: dept._id }, metadata: { name } });
  return dept;
};

exports.update = async (req, id, body) => {
  const dept = await scoped(Department, req).findById(id);
  if (!dept) throw ApiError.notFound('Department not found');

  if (body.name && body.name !== dept.name) {
    if (await scoped(Department, req).findOne({ name: body.name, _id: { $ne: dept._id } })) throw ApiError.conflict('A department with this name already exists');
    dept.name = body.name;
  }
  if (body.description !== undefined) dept.description = body.description;
  if (body.headId !== undefined) {
    await assertUserInCompany(req, body.headId, 'Department head');
    dept.headId = body.headId || undefined;
  }
  await dept.save();
  activity.log({ companyId: req.companyId, actorId: req.user._id, action: 'department.updated', entity: { type: 'department', id: dept._id }, metadata: { name: dept.name } });
  return dept;
};

exports.remove = async (req, id, { reassignTo }) => {
  const dept = await scoped(Department, req).findById(id);
  if (!dept) throw ApiError.notFound('Department not found');

  const members = await scoped(User, req).countDocuments({ departmentId: dept._id, deletedAt: null });
  if (members > 0) {
    if (!reassignTo) throw ApiError.conflict(`Department has ${members} employee(s). Choose another department to move them to.`);
    if (String(reassignTo) === String(dept._id)) throw ApiError.badRequest('Cannot reassign to the same department');
    const target = await scoped(Department, req).findById(reassignTo);
    if (!target) throw ApiError.badRequest('Target department not found');
    await scoped(User, req).updateMany({ departmentId: dept._id }, { departmentId: target._id });
  }

  await Department.deleteOne({ _id: dept._id, companyId: req.companyId });
  activity.log({ companyId: req.companyId, actorId: req.user._id, action: 'department.deleted', entity: { type: 'department', id: dept._id }, metadata: { name: dept.name } });
  return { deleted: true };
};
