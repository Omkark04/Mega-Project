const Project = require('../models/Project');
const ProjectMember = require('../models/ProjectMember');
const Task = require('../models/Task');
const User = require('../models/User');
const Department = require('../models/Department');
const Conversation = require('../models/Conversation');
const ActivityLog = require('../models/ActivityLog');
const ApiError = require('../utils/ApiError');
const { scoped } = require('../utils/tenant');
const { ROLES } = require('../config/constants');
const { loadProjectForView, loadProjectForManage, emitToProject } = require('../utils/projectAccess');
const activity = require('./activity.service');
const notifications = require('./notification.service');

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function generateKey(req, name, desiredKey) {
  const base = (desiredKey || name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4) || 'PRJ').toUpperCase();
  let key = base;
  for (let i = 1; i < 50 && (await scoped(Project, req).findOne({ key })); i += 1) {
    key = `${base}${i}`;
  }
  return key;
}

// Recompute and persist task counts & progress % for a project.
exports.recomputeProjectStats = async (companyId, projectId) => {
  const now = new Date();
  const tasks = await Task.find({ companyId, projectId, deletedAt: null }).select('status dueDate').lean();
  const counts = { total: tasks.length, todo: 0, inProgress: 0, inReview: 0, completed: 0, overdue: 0 };
  tasks.forEach((t) => {
    if (t.status === 'todo') counts.todo += 1;
    else if (t.status === 'in_progress') counts.inProgress += 1;
    else if (t.status === 'in_review') counts.inReview += 1;
    else if (t.status === 'completed') counts.completed += 1;
    if (t.dueDate && t.status !== 'completed' && new Date(t.dueDate) < now) counts.overdue += 1;
  });
  const progress = counts.total > 0 ? Math.round((counts.completed / counts.total) * 100) : 0;
  const project = await Project.findOneAndUpdate(
    { _id: projectId, companyId },
    { taskCounts: counts, progress },
    { new: true },
  );
  emitToProject(projectId, 'project:updated', { projectId, changes: { progress, taskCounts: counts } });
  return project;
};

async function assertValidManager(req, managerId) {
  const user = await scoped(User, req).findOne({ _id: managerId, isActive: true, deletedAt: null });
  if (!user) throw ApiError.badRequest('Manager not found in your company');
  if (![ROLES.COMPANY_ADMIN, ROLES.PROJECT_MANAGER].includes(user.role)) {
    throw ApiError.badRequest('Project manager must hold Company Admin or Project Manager role');
  }
  return user;
}

async function ensureMemberRecord(companyId, projectId, userId, projectRole, addedBy) {
  await ProjectMember.findOneAndUpdate(
    { companyId, projectId, userId },
    { $setOnInsert: { companyId, projectId, userId, addedBy, joinedAt: new Date() }, $set: { projectRole: projectRole || 'Member' } },
    { upsert: true, new: true },
  );
  await Conversation.updateOne(
    { companyId, projectId, type: 'project' },
    { $addToSet: { participants: { userId, role: 'member', joinedAt: new Date() } } },
  );
}

exports.list = async (req, { page, limit, status, managerId, departmentId, q }) => {
  const filter = { deletedAt: null };
  if (status) filter.status = status;
  if (managerId) filter.managerId = managerId;
  if (departmentId) filter.departmentId = departmentId;
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { key: rx }, { description: rx }];
  }

  // Non-admins only see projects they manage or are a member of
  if (req.user.role !== ROLES.COMPANY_ADMIN) {
    const memberships = await scoped(ProjectMember, req).find({ userId: req.user._id }).select('projectId').lean();
    const ids = memberships.map((m) => m.projectId);
    filter.$and = [{ $or: [{ _id: { $in: ids } }, { managerId: req.user._id }] }];
  }

  const [items, total] = await Promise.all([
    scoped(Project, req).find(filter)
      .populate('managerId', 'name email profileImage jobTitle')
      .populate('departmentId', 'name')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    scoped(Project, req).countDocuments(filter),
  ]);

  const projectIds = items.map((p) => p._id);
  const memberRows = await scoped(ProjectMember, req).find({ projectId: { $in: projectIds } })
    .populate('userId', 'name profileImage jobTitle role').lean();
  const byProject = {};
  memberRows.forEach((m) => {
    const k = String(m.projectId);
    if (!byProject[k]) byProject[k] = [];
    if (m.userId) byProject[k].push({ _id: m.userId._id, name: m.userId.name, profileImage: m.userId.profileImage, jobTitle: m.userId.jobTitle, projectRole: m.projectRole });
  });

  return {
    items: items.map((p) => ({ ...p, manager: p.managerId, members: byProject[String(p._id)] || [], memberCount: (byProject[String(p._id)] || []).length })),
    meta: { page, limit, total },
  };
};

exports.create = async (req, body) => {
  if (body.departmentId && !(await scoped(Department, req).findById(body.departmentId))) {
    throw ApiError.badRequest('Department not found');
  }
  const managerId = body.managerId || req.user._id;
  await assertValidManager(req, managerId);
  if (body.startDate && body.deadline && new Date(body.deadline) < new Date(body.startDate)) {
    throw ApiError.badRequest('Deadline must be on or after start date');
  }

  const key = await generateKey(req, body.name, body.key);
  const project = await scoped(Project, req).create({
    name: body.name,
    key,
    description: body.description,
    managerId,
    departmentId: body.departmentId || undefined,
    startDate: body.startDate || undefined,
    deadline: body.deadline || undefined,
    budget: body.budget,
    status: body.status || 'planning',
    createdBy: req.user._id,
  });

  // Auto-create project chat room
  const conv = await Conversation.create({
    companyId: req.companyId,
    type: 'project',
    name: project.name,
    projectId: project._id,
    createdBy: req.user._id,
    participants: [{ userId: managerId, role: 'admin', joinedAt: new Date() }],
  });
  project.conversationId = conv._id;
  await project.save();

  await ensureMemberRecord(req.companyId, project._id, managerId, 'Project Manager', req.user._id);

  if (Array.isArray(body.members)) {
    for (const m of body.members) {
      const u = await scoped(User, req).findOne({ _id: m.userId, isActive: true, deletedAt: null });
      if (u) await ensureMemberRecord(req.companyId, project._id, u._id, m.projectRole || u.jobTitle || 'Member', req.user._id);
    }
  }

  activity.log({ companyId: req.companyId, actorId: req.user._id, action: 'project.created', entity: { type: 'project', id: project._id, projectId: project._id }, metadata: { name: project.name, key: project.key } });
  return exports.get(req, project._id);
};

exports.get = async (req, id) => {
  await loadProjectForView(req, id);
  const project = await scoped(Project, req).findOne({ _id: id, deletedAt: null })
    .populate('managerId', 'name email profileImage jobTitle role')
    .populate('departmentId', 'name')
    .lean();
  const members = await exports.listMembers(req, id);
  return { ...project, manager: project.managerId, members };
};

exports.update = async (req, id, body) => {
  const project = await loadProjectForManage(req, id);
  const changes = [];
  const nextStart = body.startDate !== undefined ? (body.startDate ? new Date(body.startDate) : undefined) : project.startDate;
  const nextDeadline = body.deadline !== undefined ? (body.deadline ? new Date(body.deadline) : undefined) : project.deadline;
  if (nextStart && nextDeadline && nextDeadline < nextStart) {
    throw ApiError.badRequest('Deadline must be on or after start date');
  }
  if (body.departmentId) {
    const d = await scoped(Department, req).findById(body.departmentId);
    if (!d) throw ApiError.badRequest('Department not found');
  }

  const deadlineChanged = body.deadline !== undefined
    && String(project.deadline ? project.deadline.toISOString() : '') !== String(nextDeadline ? nextDeadline.toISOString() : '');

  ['name', 'description', 'status', 'departmentId'].forEach((f) => {
    if (body[f] === undefined) return;
    const val = body[f] === '' ? undefined : body[f];
    if (String(project[f] || '') !== String(val || '')) {
      changes.push({ field: f, from: project[f], to: val });
      project[f] = val;
    }
  });
  if (body.startDate !== undefined) project.startDate = nextStart;
  if (body.deadline !== undefined) {
    changes.push({ field: 'deadline', from: project.deadline, to: nextDeadline });
    project.deadline = nextDeadline;
  }
  if (body.budget !== undefined) project.budget = body.budget;
  if (body.status === 'completed' && !project.completedAt) project.completedAt = new Date();
  if (body.status && body.status !== 'completed') project.completedAt = undefined;

  await project.save();
  if (body.name && project.conversationId) {
    await Conversation.updateOne({ _id: project.conversationId }, { name: project.name });
  }

  activity.log({ companyId: req.companyId, actorId: req.user._id, action: 'project.updated', entity: { type: 'project', id: project._id, projectId: project._id }, changes, metadata: { name: project.name } });
  emitToProject(project._id, 'project:updated', { projectId: project._id, changes: body });

  if (deadlineChanged && nextDeadline) {
    const members = await scoped(ProjectMember, req).find({ projectId: project._id }).select('userId').lean();
    members.forEach(({ userId }) => {
      if (String(userId) !== String(req.user._id)) {
        notifications.notify({
          companyId: req.companyId, userId, type: 'project_deadline_changed', actorId: req.user._id,
          title: `Deadline updated on ${project.name}`,
          body: `New deadline: ${nextDeadline.toISOString().slice(0, 10)}`,
          entity: { type: 'project', id: project._id, projectId: project._id },
        }).catch(() => null);
      }
    });
  }
  return exports.get(req, project._id);
};

exports.assignManager = async (req, id, { managerId }) => {
  const project = await scoped(Project, req).findOne({ _id: id, deletedAt: null });
  if (!project) throw ApiError.notFound('Project not found');
  const manager = await assertValidManager(req, managerId);
  const prev = project.managerId;
  project.managerId = manager._id;
  await project.save();

  await ensureMemberRecord(req.companyId, project._id, manager._id, 'Project Manager', req.user._id);
  activity.log({ companyId: req.companyId, actorId: req.user._id, action: 'project.manager_assigned', entity: { type: 'project', id: project._id, projectId: project._id }, changes: [{ field: 'managerId', from: prev, to: manager._id }], metadata: { name: project.name, managerName: manager.name } });
  return exports.get(req, project._id);
};

exports.setStatus = (req, id, { status }) => exports.update(req, id, { status });

exports.remove = async (req, id) => {
  const project = await loadProjectForManage(req, id);
  const now = new Date();
  project.deletedAt = now;
  project.status = 'archived';
  await project.save();
  await Task.updateMany({ companyId: req.companyId, projectId: project._id, deletedAt: null }, { deletedAt: now });
  activity.log({ companyId: req.companyId, actorId: req.user._id, action: 'project.deleted', entity: { type: 'project', id: project._id, projectId: project._id }, metadata: { name: project.name } });
  return { deleted: true };
};

exports.listMembers = async (req, id) => {
  await loadProjectForView(req, id);
  const rows = await scoped(ProjectMember, req).find({ projectId: id })
    .populate('userId', 'name email profileImage jobTitle role departmentId isActive')
    .sort({ joinedAt: 1 }).lean();
  return rows.filter((r) => r.userId).map((r) => ({
    _id: r._id,
    userId: r.userId._id,
    user: r.userId,
    projectRole: r.projectRole || r.userId.jobTitle || 'Member',
    joinedAt: r.joinedAt,
  }));
};

exports.addMember = async (req, id, { userId, projectRole }) => {
  const project = await loadProjectForManage(req, id);
  const user = await scoped(User, req).findOne({ _id: userId, isActive: true, deletedAt: null });
  if (!user) throw ApiError.badRequest('Employee not found in your company');

  await ensureMemberRecord(req.companyId, project._id, user._id, projectRole || user.jobTitle || 'Member', req.user._id);
  activity.log({ companyId: req.companyId, actorId: req.user._id, action: 'project.member_added', entity: { type: 'project', id: project._id, projectId: project._id }, metadata: { name: project.name, memberName: user.name } });
  emitToProject(project._id, 'member:added', { projectId: project._id, userId: user._id });

  if (String(user._id) !== String(req.user._id)) {
    notifications.notify({
      companyId: req.companyId, userId: user._id, type: 'project_member_added', actorId: req.user._id,
      title: `You were added to ${project.name}`,
      body: `Role: ${projectRole || user.jobTitle || 'Member'}`,
      entity: { type: 'project', id: project._id, projectId: project._id },
    }).catch(() => null);
  }
  return exports.listMembers(req, project._id);
};

exports.removeMember = async (req, id, userId) => {
  const project = await loadProjectForManage(req, id);
  if (project.managerId && String(project.managerId) === String(userId)) {
    throw ApiError.badRequest('Assign a different project manager before removing this member');
  }
  const removed = await ProjectMember.findOneAndDelete({ companyId: req.companyId, projectId: project._id, userId });
  if (!removed) throw ApiError.notFound('Member not found in project');

  await Promise.all([
    Task.updateMany({ companyId: req.companyId, projectId: project._id, assignees: userId }, { $pull: { assignees: userId } }),
    Conversation.updateOne({ companyId: req.companyId, projectId: project._id, type: 'project' }, { $pull: { participants: { userId } } }),
  ]);
  activity.log({ companyId: req.companyId, actorId: req.user._id, action: 'project.member_removed', entity: { type: 'project', id: project._id, projectId: project._id }, metadata: { name: project.name, userId } });
  emitToProject(project._id, 'member:removed', { projectId: project._id, userId });
  return { removed: true };
};

exports.activity = async (req, id, { before, limit = 30 }) => {
  const { project } = await loadProjectForView(req, id);
  const filter = { companyId: req.companyId, $or: [{ 'entity.projectId': project._id }, { 'entity.type': 'project', 'entity.id': project._id }] };
  if (before) filter._id = { $lt: before };
  const rows = await ActivityLog.find(filter).sort({ _id: -1 }).limit(limit + 1).populate('actorId', 'name profileImage').lean();
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  return { items, nextCursor: hasMore ? items[items.length - 1]._id : null };
};

exports.summaryStats = async (req, id) => {
  const { project } = await loadProjectForView(req, id);
  const updated = await exports.recomputeProjectStats(req.companyId, project._id);
  const byPriority = await Task.aggregate([
    { $match: { companyId: req.companyId, projectId: project._id, deletedAt: null } },
    { $group: { _id: '$priority', count: { $sum: 1 } } },
  ]);
  return {
    progress: updated.progress,
    taskCounts: updated.taskCounts,
    byPriority: Object.fromEntries(byPriority.map((r) => [r._id, r.count])),
  };
};
