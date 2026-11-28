const Project = require('../models/Project');
const ProjectMember = require('../models/ProjectMember');
const Task = require('../models/Task');
const Subtask = require('../models/Subtask');
const Comment = require('../models/Comment');
const Attachment = require('../models/Attachment');
const ActivityLog = require('../models/ActivityLog');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { scoped } = require('../utils/tenant');
const { ROLES } = require('../config/constants');
const { loadProjectForView, loadProjectForManage, canEmployeeEditTaskFields, emitToProject } = require('../utils/projectAccess');
const { recomputeProjectStats } = require('./project.service');
const activity = require('./activity.service');
const notifications = require('./notification.service');

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const POSITION_STEP = 1000;

async function validateAssignees(req, projectId, assigneeIds = []) {
  if (!assigneeIds.length) return [];
  const uniqueIds = [...new Set(assigneeIds.map(String))];
  const users = await scoped(User, req).find({ _id: { $in: uniqueIds }, isActive: true, deletedAt: null }).select('_id name').lean();
  if (users.length !== uniqueIds.length) throw ApiError.badRequest('One or more assignees were not found in your company');

  // Auto-add assignees to project members if not already present so they can see the task
  for (const u of users) {
    await ProjectMember.findOneAndUpdate(
      { companyId: req.companyId, projectId, userId: u._id },
      { $setOnInsert: { companyId: req.companyId, projectId, userId: u._id, projectRole: 'Member', addedBy: req.user._id, joinedAt: new Date() } },
      { upsert: true },
    );
  }
  return users.map((u) => u._id);
}

async function nextPosition(companyId, projectId, status) {
  const last = await Task.findOne({ companyId, projectId, status, deletedAt: null }).sort({ position: -1 }).select('position').lean();
  return last ? last.position + POSITION_STEP : POSITION_STEP;
}

async function allocateNumbers(companyId, projectId, count = 1) {
  const updated = await Project.findOneAndUpdate(
    { _id: projectId, companyId },
    { $inc: { taskSeq: count } },
    { new: true },
  ).select('taskSeq key').lean();
  const start = updated.taskSeq - count + 1;
  return { start, key: updated.key };
}

const populateTask = (query) =>
  query
    .populate('assignees', 'name email profileImage jobTitle role')
    .populate('reporterId', 'name email profileImage')
    .populate('projectId', 'name key status');

exports.loadTaskForView = async (req, taskId) => {
  const task = await scoped(Task, req).findOne({ _id: taskId, deletedAt: null });
  if (!task) throw ApiError.notFound('Task not found');
  const { project, isManager } = await loadProjectForView(req, task.projectId);
  return { task, project, isManager };
};

exports.list = async (req, projectId, { status, assignee, priority, label, overdue, q }) => {
  const { project } = await loadProjectForView(req, projectId);
  const filter = { projectId: project._id, deletedAt: null };
  if (status) filter.status = status;
  if (assignee) filter.assignees = assignee;
  if (priority) filter.priority = priority;
  if (label) filter.labels = label;
  if (overdue === true) {
    filter.dueDate = { $lt: new Date() };
    filter.status = { $ne: 'completed' };
  }
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ title: rx }, { description: rx }, { labels: rx }];
  }

  return populateTask(scoped(Task, req).find(filter).sort({ status: 1, position: 1, createdAt: 1 })).lean();
};

exports.mine = async (req, { status, priority, overdue, q }) => {
  const filter = { assignees: req.user._id, deletedAt: null };
  if (status) filter.status = status;
  if (priority) filter.priority = priority;
  if (overdue === true) {
    filter.dueDate = { $lt: new Date() };
    filter.status = { $ne: 'completed' };
  }
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ title: rx }, { description: rx }];
  }
  return populateTask(scoped(Task, req).find(filter).sort({ dueDate: 1, priority: -1, createdAt: -1 })).lean();
};

exports.get = async (req, id) => {
  await exports.loadTaskForView(req, id);
  return populateTask(scoped(Task, req).findOne({ _id: id, deletedAt: null })).lean();
};

exports.create = async (req, projectId, body) => {
  const project = await loadProjectForManage(req, projectId);
  const status = body.status || 'todo';
  const [assignees, position, { start: number }] = await Promise.all([
    validateAssignees(req, project._id, body.assignees || []),
    nextPosition(req.companyId, project._id, status),
    allocateNumbers(req.companyId, project._id, 1),
  ]);

  const task = await scoped(Task, req).create({
    projectId: project._id,
    number,
    title: body.title,
    description: body.description,
    status,
    position,
    priority: body.priority || 'medium',
    assignees,
    reporterId: req.user._id,
    startDate: body.startDate || undefined,
    dueDate: body.dueDate || undefined,
    estimateHours: body.estimateHours,
    labels: body.labels || [],
    completedAt: status === 'completed' ? new Date() : undefined,
    aiGenerated: !!body.aiGenerated,
  });

  await recomputeProjectStats(req.companyId, project._id);
  const full = await exports.get(req, task._id);

  activity.log({
    companyId: req.companyId, actorId: req.user._id, action: 'task.created',
    entity: { type: 'task', id: task._id, projectId: project._id },
    metadata: { title: task.title, key: `${project.key}-${task.number}` },
  });
  emitToProject(project._id, 'task:created', full);

  assignees.forEach((uid) => {
    if (String(uid) !== String(req.user._id)) {
      notifications.notify({
        companyId: req.companyId, userId: uid, type: 'task_assigned', actorId: req.user._id,
        title: `New task assigned: ${task.title}`,
        body: `Project: ${project.name}`,
        entity: { type: 'task', id: task._id, projectId: project._id },
      }).catch(() => null);
    }
  });
  return full;
};

exports.bulkCreate = async (req, projectId, { tasks }) => {
  const project = await loadProjectForManage(req, projectId);
  const { start } = await allocateNumbers(req.companyId, project._id, tasks.length);
  let pos = await nextPosition(req.companyId, project._id, 'todo');

  const docs = tasks.map((t, i) => {
    const doc = {
      companyId: req.companyId,
      projectId: project._id,
      number: start + i,
      title: t.title,
      description: t.description,
      status: t.status || 'todo',
      position: pos,
      priority: t.priority || 'medium',
      reporterId: req.user._id,
      estimateHours: t.estimateHours,
      labels: t.labels || [],
      aiGenerated: t.aiGenerated !== undefined ? t.aiGenerated : true,
    };
    pos += POSITION_STEP;
    return doc;
  });

  const created = await Task.insertMany(docs);
  await recomputeProjectStats(req.companyId, project._id);
  activity.log({
    companyId: req.companyId, actorId: req.user._id, action: 'task.bulk_created',
    entity: { type: 'project', id: project._id, projectId: project._id },
    metadata: { count: created.length },
  });
  emitToProject(project._id, 'task:created', { bulk: true, count: created.length });
  return populateTask(scoped(Task, req).find({ _id: { $in: created.map((c) => c._id) } })).lean();
};

exports.update = async (req, id, body) => {
  const { task, project, isManager } = await exports.loadTaskForView(req, id);

  if (!isManager && req.user.role === ROLES.EMPLOYEE) {
    const canEditAll = await canEmployeeEditTaskFields(req.companyId);
    const nonStatusKeys = Object.keys(body).filter((k) => k !== 'status');
    if (!canEditAll && nonStatusKeys.length > 0) {
      throw ApiError.forbidden('Employees can only update task status, subtasks and comments');
    }
    if (body.assignees !== undefined || body.dueDate !== undefined || body.priority !== undefined) {
      if (!canEditAll) throw ApiError.forbidden('Only a project manager or admin can edit priority, deadline or assignees');
    }
  }

  const changes = [];
  let statusChanged = false;

  if (body.status !== undefined && body.status !== task.status) {
    changes.push({ field: 'status', from: task.status, to: body.status });
    task.status = body.status;
    task.completedAt = body.status === 'completed' ? new Date() : undefined;
    task.position = await nextPosition(req.companyId, project._id, body.status);
    statusChanged = true;
  }

  ['title', 'description', 'priority', 'estimateHours', 'labels'].forEach((f) => {
    if (body[f] === undefined) return;
    if (JSON.stringify(task[f]) !== JSON.stringify(body[f])) {
      changes.push({ field: f, from: task[f], to: body[f] });
      task[f] = body[f];
    }
  });

  ['startDate', 'dueDate'].forEach((f) => {
    if (body[f] === undefined) return;
    const next = body[f] ? new Date(body[f]) : undefined;
    const prevStr = task[f] ? task[f].toISOString() : '';
    const nextStr = next ? next.toISOString() : '';
    if (prevStr !== nextStr) {
      changes.push({ field: f, from: task[f], to: next });
      task[f] = next;
    }
  });

  let newlyAssigned = [];
  if (body.assignees !== undefined) {
    const prevSet = new Set((task.assignees || []).map(String));
    const valid = await validateAssignees(req, project._id, body.assignees);
    newlyAssigned = valid.filter((uid) => !prevSet.has(String(uid)));
    if (JSON.stringify([...prevSet].sort()) !== JSON.stringify(valid.map(String).sort())) {
      changes.push({ field: 'assignees', from: task.assignees, to: valid });
      task.assignees = valid;
    }
  }

  if (changes.length) {
    await task.save();
    if (statusChanged || changes.some((c) => c.field === 'dueDate')) {
      await recomputeProjectStats(req.companyId, project._id);
    }
    activity.log({
      companyId: req.companyId, actorId: req.user._id,
      action: statusChanged ? 'task.status_changed' : 'task.updated',
      entity: { type: 'task', id: task._id, projectId: project._id },
      changes, metadata: { title: task.title },
    });
  }

  const full = await exports.get(req, task._id);
  emitToProject(project._id, 'task:updated', { taskId: task._id, task: full, changes, updatedBy: req.user._id });

  newlyAssigned.forEach((uid) => {
    if (String(uid) !== String(req.user._id)) {
      notifications.notify({
        companyId: req.companyId, userId: uid, type: 'task_assigned', actorId: req.user._id,
        title: `Task assigned: ${task.title}`, body: `Project: ${project.name}`,
        entity: { type: 'task', id: task._id, projectId: project._id },
      }).catch(() => null);
    }
  });

  if (statusChanged) {
    const recipients = new Set([...(task.assignees || []).map(String), project.managerId ? String(project.managerId) : null].filter(Boolean));
    recipients.delete(String(req.user._id));
    recipients.forEach((uid) => {
      notifications.notify({
        companyId: req.companyId, userId: uid, type: 'task_status_changed', actorId: req.user._id,
        title: `${task.title} moved to ${task.status.replace('_', ' ')}`,
        body: `Updated by ${req.user.name}`,
        entity: { type: 'task', id: task._id, projectId: project._id },
      }).catch(() => null);
    });
  }

  return full;
};

// Fractional positioning for Kanban drag-and-drop; auto-rebalances if gap becomes too small.
exports.move = async (req, id, { status, beforeId, afterId }) => {
  const { task, project } = await exports.loadTaskForView(req, id);
  const prevStatus = task.status;
  const statusChanged = status !== prevStatus;

  const [before, after] = await Promise.all([
    beforeId ? scoped(Task, req).findOne({ _id: beforeId, projectId: project._id, deletedAt: null }).select('position').lean() : null,
    afterId ? scoped(Task, req).findOne({ _id: afterId, projectId: project._id, deletedAt: null }).select('position').lean() : null,
  ]);

  let position;
  if (after && before) position = (after.position + before.position) / 2;
  else if (after) position = after.position + POSITION_STEP;
  else if (before) position = before.position / 2;
  else position = await nextPosition(req.companyId, project._id, status);

  task.status = status;
  task.position = position;
  if (statusChanged) {
    task.completedAt = status === 'completed' ? new Date() : undefined;
  }
  await task.save();

  // Rebalance column if fractional gap collapsed
  if ((after && Math.abs(position - after.position) < 0.001) || (before && Math.abs(before.position - position) < 0.001)) {
    const col = await scoped(Task, req).find({ projectId: project._id, status, deletedAt: null }).sort({ position: 1 }).select('_id').lean();
    await Promise.all(col.map((c, idx) => Task.updateOne({ _id: c._id }, { position: (idx + 1) * POSITION_STEP })));
  }

  if (statusChanged) {
    await recomputeProjectStats(req.companyId, project._id);
    activity.log({
      companyId: req.companyId, actorId: req.user._id, action: 'task.status_changed',
      entity: { type: 'task', id: task._id, projectId: project._id },
      changes: [{ field: 'status', from: prevStatus, to: status }],
      metadata: { title: task.title },
    });
  }

  const full = await exports.get(req, task._id);
  emitToProject(project._id, 'task:moved', { taskId: task._id, status, position: task.position, task: full, updatedBy: req.user._id });
  return full;
};

exports.assign = (req, id, { assignees }) => exports.update(req, id, { assignees });

exports.remove = async (req, id) => {
  const { task, project } = await exports.loadTaskForView(req, id);
  await loadProjectForManage(req, project._id);

  task.deletedAt = new Date();
  await task.save();
  await Promise.all([
    Subtask.deleteMany({ companyId: req.companyId, taskId: task._id }),
    Comment.updateMany({ companyId: req.companyId, taskId: task._id }, { deletedAt: new Date() }),
    recomputeProjectStats(req.companyId, project._id),
  ]);

  activity.log({
    companyId: req.companyId, actorId: req.user._id, action: 'task.deleted',
    entity: { type: 'task', id: task._id, projectId: project._id },
    metadata: { title: task.title },
  });
  emitToProject(project._id, 'task:deleted', { taskId: task._id });
  return { deleted: true };
};

exports.activity = async (req, id) => {
  const { task } = await exports.loadTaskForView(req, id);
  return ActivityLog.find({ companyId: req.companyId, 'entity.type': 'task', 'entity.id': task._id })
    .sort({ createdAt: -1 }).limit(100).populate('actorId', 'name profileImage').lean();
};

exports.attachments = async (req, id) => {
  const { task } = await exports.loadTaskForView(req, id);
  return scoped(Attachment, req).find({
    'context.type': 'task', 'context.id': task._id, status: 'ready', deletedAt: null,
  }).populate('uploaderId', 'name profileImage').sort({ createdAt: -1 }).lean();
};
