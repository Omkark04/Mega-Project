const Subtask = require('../models/Subtask');
const Task = require('../models/Task');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { scoped } = require('../utils/tenant');
const { loadProjectForView, emitToProject } = require('../utils/projectAccess');
const { loadTaskForView } = require('./task.service');

async function recomputeChecklist(companyId, taskId, projectId) {
  const rows = await Subtask.find({ companyId, taskId }).select('isDone').lean();
  const checklistCount = { total: rows.length, done: rows.filter((r) => r.isDone).length };
  await Task.updateOne({ _id: taskId, companyId }, { checklistCount });
  emitToProject(projectId, 'task:updated', { taskId, changes: [{ field: 'checklistCount', to: checklistCount }] });
}

exports.list = async (req, taskId) => {
  const { task } = await loadTaskForView(req, taskId);
  return scoped(Subtask, req).find({ taskId: task._id })
    .populate('assigneeId', 'name profileImage')
    .sort({ order: 1, createdAt: 1 }).lean();
};

exports.create = async (req, taskId, { title, assigneeId }) => {
  const { task, project } = await loadTaskForView(req, taskId);
  if (assigneeId && !(await scoped(User, req).exists({ _id: assigneeId, isActive: true, deletedAt: null }))) {
    throw ApiError.badRequest('Assignee not found in your company');
  }
  const last = await scoped(Subtask, req).findOne({ taskId: task._id }).sort({ order: -1 }).select('order').lean();
  const order = last ? last.order + 1 : 1;

  const sub = await scoped(Subtask, req).create({
    taskId: task._id,
    title,
    assigneeId: assigneeId || undefined,
    order,
  });
  await recomputeChecklist(req.companyId, task._id, project._id);
  return scoped(Subtask, req).findById(sub._id).populate('assigneeId', 'name profileImage').lean();
};

exports.update = async (req, id, body) => {
  const sub = await scoped(Subtask, req).findById(id);
  if (!sub) throw ApiError.notFound('Subtask not found');
  const task = await scoped(Task, req).findOne({ _id: sub.taskId, deletedAt: null });
  if (!task) throw ApiError.notFound('Task not found');
  await loadProjectForView(req, task.projectId);

  if (body.title !== undefined) sub.title = body.title;
  if (body.isDone !== undefined) {
    sub.isDone = body.isDone;
    sub.completedAt = body.isDone ? new Date() : undefined;
  }
  if (body.assigneeId !== undefined) sub.assigneeId = body.assigneeId || undefined;
  await sub.save();

  await recomputeChecklist(req.companyId, task._id, task.projectId);
  return scoped(Subtask, req).findById(sub._id).populate('assigneeId', 'name profileImage').lean();
};

exports.remove = async (req, id) => {
  const sub = await scoped(Subtask, req).findById(id);
  if (!sub) throw ApiError.notFound('Subtask not found');
  const task = await scoped(Task, req).findOne({ _id: sub.taskId, deletedAt: null });
  if (!task) throw ApiError.notFound('Task not found');
  await loadProjectForView(req, task.projectId);

  await Subtask.deleteOne({ _id: sub._id, companyId: req.companyId });
  await recomputeChecklist(req.companyId, task._id, task.projectId);
  return { deleted: true };
};
