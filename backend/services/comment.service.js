const Comment = require('../models/Comment');
const Task = require('../models/Task');
const ProjectMember = require('../models/ProjectMember');
const ApiError = require('../utils/ApiError');
const { scoped } = require('../utils/tenant');
const { loadProjectForView, emitToProject } = require('../utils/projectAccess');
const { loadTaskForView } = require('./task.service');
const activity = require('./activity.service');
const notifications = require('./notification.service');

// Only allow mentions of users who belong to this project (or its manager).
async function filterProjectMentions(companyId, project, mentionIds = []) {
  if (!mentionIds.length) return [];
  const unique = [...new Set(mentionIds.map(String))];
  const members = await ProjectMember.find({ companyId, projectId: project._id, userId: { $in: unique } }).select('userId').lean();
  const allowed = new Set(members.map((m) => String(m.userId)));
  if (project.managerId) allowed.add(String(project.managerId));
  return unique.filter((id) => allowed.has(id));
}

async function syncCommentCount(companyId, taskId) {
  const commentCount = await Comment.countDocuments({ companyId, taskId, deletedAt: null });
  await Task.updateOne({ _id: taskId, companyId }, { commentCount });
}

exports.list = async (req, taskId) => {
  const { task } = await loadTaskForView(req, taskId);
  return scoped(Comment, req).find({ taskId: task._id, deletedAt: null })
    .populate('authorId', 'name email profileImage jobTitle role')
    .populate('mentions', 'name email')
    .sort({ createdAt: 1 }).lean();
};

exports.create = async (req, taskId, { body, mentions = [] }) => {
  const { task, project } = await loadTaskForView(req, taskId);
  const validMentions = await filterProjectMentions(req.companyId, project, mentions);

  const comment = await scoped(Comment, req).create({
    projectId: project._id,
    taskId: task._id,
    authorId: req.user._id,
    body,
    mentions: validMentions,
  });
  await syncCommentCount(req.companyId, task._id);

  const full = await scoped(Comment, req).findById(comment._id)
    .populate('authorId', 'name email profileImage jobTitle role')
    .populate('mentions', 'name email').lean();

  activity.log({
    companyId: req.companyId, actorId: req.user._id, action: 'task.commented',
    entity: { type: 'task', id: task._id, projectId: project._id },
    metadata: { title: task.title, preview: body.slice(0, 120) },
  });
  emitToProject(project._id, 'comment:new', full);

  const mentionedSet = new Set(validMentions.map(String));
  mentionedSet.delete(String(req.user._id));
  mentionedSet.forEach((uid) => {
    notifications.notify({
      companyId: req.companyId, userId: uid, type: 'mention', actorId: req.user._id,
      title: `${req.user.name} mentioned you on "${task.title}"`,
      body: body.slice(0, 140),
      entity: { type: 'task', id: task._id, projectId: project._id },
    }).catch(() => null);
  });

  // Also notify task assignees (who weren't already mentioned)
  (task.assignees || []).map(String).forEach((uid) => {
    if (uid !== String(req.user._id) && !mentionedSet.has(uid)) {
      notifications.notify({
        companyId: req.companyId, userId: uid, type: 'task_comment', actorId: req.user._id,
        title: `New comment on "${task.title}"`,
        body: `${req.user.name}: ${body.slice(0, 120)}`,
        entity: { type: 'task', id: task._id, projectId: project._id },
      }).catch(() => null);
    }
  });
  return full;
};

exports.update = async (req, id, { body }) => {
  const comment = await scoped(Comment, req).findOne({ _id: id, deletedAt: null });
  if (!comment) throw ApiError.notFound('Comment not found');
  if (String(comment.authorId) !== String(req.user._id)) {
    throw ApiError.forbidden('You can only edit your own comments');
  }
  comment.body = body;
  comment.editedAt = new Date();
  await comment.save();
  return scoped(Comment, req).findById(comment._id)
    .populate('authorId', 'name email profileImage jobTitle role')
    .populate('mentions', 'name email').lean();
};

exports.remove = async (req, id) => {
  const comment = await scoped(Comment, req).findOne({ _id: id, deletedAt: null });
  if (!comment) throw ApiError.notFound('Comment not found');
  const { isManager } = await loadProjectForView(req, comment.projectId);
  if (String(comment.authorId) !== String(req.user._id) && !isManager) {
    throw ApiError.forbidden('You cannot delete this comment');
  }
  comment.deletedAt = new Date();
  await comment.save();
  await syncCommentCount(req.companyId, comment.taskId);
  return { deleted: true };
};
