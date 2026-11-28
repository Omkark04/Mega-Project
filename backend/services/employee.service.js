const User = require('../models/User');
const Company = require('../models/Company');
const Department = require('../models/Department');
const AuthToken = require('../models/AuthToken');
const ProjectMember = require('../models/ProjectMember');
const Project = require('../models/Project');
const Task = require('../models/Task');
const Conversation = require('../models/Conversation');
const ApiError = require('../utils/ApiError');
const { scoped } = require('../utils/tenant');
const { ROLES } = require('../config/constants');
const activity = require('./activity.service');

const FULL_SELECT = '-password -tokenVersion -failedLoginCount -lockUntil -googleId -notificationPrefs';
const DIRECTORY_SELECT = 'name email jobTitle role departmentId profileImage isActive';

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isManager = (role) => role === ROLES.COMPANY_ADMIN || role === ROLES.PROJECT_MANAGER;

async function ownerIdOf(req) {
  const c = await Company.findById(req.companyId).select('ownerId');
  return c && c.ownerId ? String(c.ownerId) : null;
}

exports.list = async (req, { page, limit, role, departmentId, isActive, q }) => {
  const filter = { deletedAt: null };
  if (role) filter.role = role;
  if (departmentId) filter.departmentId = departmentId;
  if (isActive !== undefined) filter.isActive = isActive;
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { jobTitle: rx }];
  }
  // Employees only see a limited directory and only active colleagues
  const full = isManager(req.user.role);
  if (!full) filter.isActive = true;

  const [items, total] = await Promise.all([
    scoped(User, req).find(filter).select(full ? FULL_SELECT : DIRECTORY_SELECT)
      .populate('departmentId', 'name').sort({ name: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    scoped(User, req).countDocuments(filter),
  ]);
  return { items, meta: { page, limit, total } };
};

exports.get = async (req, id) => {
  const full = isManager(req.user.role);
  const user = await scoped(User, req).findOne({ _id: id, deletedAt: null }).select(full ? FULL_SELECT : DIRECTORY_SELECT).populate('departmentId', 'name').lean();
  if (!user) throw ApiError.notFound('Employee not found');
  return user;
};

exports.create = async (req, { name, email, password, role, departmentId, jobTitle }) => {
  if (await User.exists({ email })) throw ApiError.conflict('An account with this email already exists');
  if (departmentId && !(await scoped(Department, req).findById(departmentId))) {
    throw ApiError.badRequest('Department not found');
  }

  const user = await User.create({
    name,
    email,
    password,
    role: role || ROLES.EMPLOYEE,
    companyId: req.companyId,
    departmentId: departmentId || undefined,
    jobTitle: jobTitle || undefined,
    isEmailVerified: true,
    isActive: true,
  });

  activity.log({
    companyId: req.companyId,
    actorId: req.user._id,
    action: 'invitation.accepted',
    entity: { type: 'user', id: user._id },
    metadata: { name: user.name, email: user.email, role: user.role },
  });
  return exports.get(req, user._id);
};

exports.update = async (req, id, body) => {
  const target = await scoped(User, req).findOne({ _id: id, deletedAt: null });
  if (!target) throw ApiError.notFound('Employee not found');

  const isSelf = String(target._id) === String(req.user._id);
  const isOwner = String(target._id) === (await ownerIdOf(req));
  const changes = [];
  let revokeSessions = false;

  if (body.role !== undefined && body.role !== target.role) {
    if (isSelf) throw ApiError.badRequest('You cannot change your own role');
    if (isOwner) throw ApiError.forbidden('The workspace owner role cannot be changed');
    changes.push({ field: 'role', from: target.role, to: body.role });
    target.role = body.role;
    target.tokenVersion += 1; // force token refresh so new permissions apply
  }

  if (body.isActive !== undefined && body.isActive !== target.isActive) {
    if (isSelf) throw ApiError.badRequest('You cannot deactivate yourself');
    if (isOwner) throw ApiError.forbidden('The workspace owner cannot be deactivated');
    changes.push({ field: 'isActive', from: target.isActive, to: body.isActive });
    target.isActive = body.isActive;
    if (!body.isActive) { target.tokenVersion += 1; revokeSessions = true; }
  }

  if (body.departmentId !== undefined) {
    let next = null;
    if (body.departmentId) {
      const dept = await scoped(Department, req).findById(body.departmentId);
      if (!dept) throw ApiError.badRequest('Department not found');
      next = dept._id;
    }
    if (String(target.departmentId || '') !== String(next || '')) {
      changes.push({ field: 'departmentId', from: target.departmentId, to: next });
      target.departmentId = next || undefined;
    }
  }

  if (body.jobTitle !== undefined && body.jobTitle !== (target.jobTitle || '')) {
    changes.push({ field: 'jobTitle', from: target.jobTitle, to: body.jobTitle });
    target.jobTitle = body.jobTitle;
  }

  if (changes.length) {
    await target.save();
    if (revokeSessions) await AuthToken.updateMany({ userId: target._id, type: 'refresh', revokedAt: { $exists: false } }, { revokedAt: new Date() });
    activity.log({ companyId: req.companyId, actorId: req.user._id, action: 'employee.updated', entity: { type: 'user', id: target._id }, changes, metadata: { name: target.name } });
  }
  return exports.get(req, target._id);
};

exports.remove = async (req, id, { reassignTo }) => {
  const target = await scoped(User, req).findOne({ _id: id, deletedAt: null });
  if (!target) throw ApiError.notFound('Employee not found');
  if (String(target._id) === String(req.user._id)) throw ApiError.badRequest('You cannot remove yourself');
  if (String(target._id) === (await ownerIdOf(req))) throw ApiError.forbidden('The workspace owner cannot be removed');

  const companyId = req.companyId;
  if (reassignTo) {
    const assignee = await scoped(User, req).findOne({ _id: reassignTo, isActive: true, deletedAt: null });
    if (!assignee || String(assignee._id) === String(target._id)) throw ApiError.badRequest('Invalid reassignment target');
    await Task.updateMany({ companyId, assignees: target._id }, { $addToSet: { assignees: assignee._id } });
  }
  await Promise.all([
    Task.updateMany({ companyId, assignees: target._id }, { $pull: { assignees: target._id } }),
    ProjectMember.deleteMany({ companyId, userId: target._id }),
    Project.updateMany({ companyId, managerId: target._id }, { $unset: { managerId: 1 } }),
    Department.updateMany({ companyId, headId: target._id }, { $unset: { headId: 1 } }),
    Conversation.updateMany({ companyId, type: { $ne: 'direct' }, 'participants.userId': target._id }, { $pull: { participants: { userId: target._id } } }),
    AuthToken.updateMany({ userId: target._id, type: 'refresh', revokedAt: { $exists: false } }, { revokedAt: new Date() }),
  ]);

  const { name, email } = target;
  target.isActive = false;
  target.deletedAt = new Date();
  target.tokenVersion += 1;
  target.email = `removed+${target._id}@worksync.invalid`; // frees the address for future invitations
  target.googleId = undefined;
  await target.save();

  activity.log({ companyId, actorId: req.user._id, action: 'employee.removed', entity: { type: 'user', id: target._id }, metadata: { name, email } });
  return { removed: true };
};
