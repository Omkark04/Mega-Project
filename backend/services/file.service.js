const Attachment = require('../models/Attachment');
const Task = require('../models/Task');
const Conversation = require('../models/Conversation');
const Company = require('../models/Company');
const ApiError = require('../utils/ApiError');
const { scoped } = require('../utils/tenant');
const { loadProjectForView } = require('../utils/projectAccess');
const { loadTaskForView } = require('./task.service');
const storage = require('./storage.service');
const activity = require('./activity.service');

async function verifyContextAccess(req, { type, id }) {
  if (type === 'task') {
    const { task, project, isManager } = await loadTaskForView(req, id);
    return { entityId: task._id, projectId: project._id, isManager };
  }
  if (type === 'project') {
    const { project, isManager } = await loadProjectForView(req, id);
    return { entityId: project._id, projectId: project._id, isManager };
  }
  if (type === 'message' || type === 'conversation') {
    const conv = await scoped(Conversation, req).findOne({ _id: id, 'participants.userId': req.user._id }).select('participants').lean();
    if (!conv) throw ApiError.notFound('Conversation not found');
    const me = (conv.participants || []).find((p) => String(p.userId) === String(req.user._id));
    return { entityId: conv._id, isManager: !!(me && me.role === 'admin') };
  }
  throw ApiError.badRequest('Unsupported file context');
}

async function syncTaskAttachmentCount(companyId, taskId) {
  const count = await Attachment.countDocuments({ companyId, 'context.type': 'task', 'context.id': taskId, status: 'ready', deletedAt: null });
  await Task.updateOne({ _id: taskId, companyId }, { attachmentCount: count });
}

exports.presign = async (req, { filename, mimeType, size, context }) => {
  if (!storage.isConfigured()) throw new ApiError(503, 'STORAGE_UNAVAILABLE', 'Cloudflare R2 storage is not configured');
  storage.validateFile({ mimeType, size });
  await verifyContextAccess(req, context);

  const company = await Company.findById(req.companyId).select('storage').lean();
  const used = (company && company.storage && company.storage.usedBytes) || 0;
  const quota = (company && company.storage && company.storage.quotaBytes) || 5 * 1024 * 1024 * 1024;
  if (used + size > quota) throw new ApiError(413, 'QUOTA_EXCEEDED', 'Company storage quota exceeded');

  const key = storage.buildKey(req.companyId, context.type, filename);
  const file = await scoped(Attachment, req).create({
    uploaderId: req.user._id,
    context,
    key,
    originalName: filename,
    mimeType,
    size,
    status: 'pending',
  });
  return { fileId: file._id, uploadUrl: await storage.presignUpload(key, mimeType), headers: { 'Content-Type': mimeType } };
};

exports.confirm = async (req, id) => {
  const file = await scoped(Attachment, req).findOne({ _id: id, uploaderId: req.user._id, status: 'pending' });
  if (!file) throw ApiError.notFound('Pending upload not found');

  let head;
  try {
    head = await storage.headObject(file.key);
  } catch {
    throw ApiError.badRequest('Uploaded file not found in Cloudflare R2');
  }
  storage.validateFile({ mimeType: head.ContentType || file.mimeType, size: head.ContentLength || file.size });

  file.status = 'ready';
  file.size = head.ContentLength || file.size;
  await file.save();

  await Company.updateOne({ _id: req.companyId }, { $inc: { 'storage.usedBytes': file.size } });
  if (file.context.type === 'task') {
    await syncTaskAttachmentCount(req.companyId, file.context.id);
    activity.log({
      companyId: req.companyId, actorId: req.user._id, action: 'task.attachment_added',
      entity: { type: 'task', id: file.context.id }, metadata: { filename: file.originalName },
    });
  }
  return scoped(Attachment, req).findById(file._id).populate('uploaderId', 'name profileImage').lean();
};

exports.download = async (req, id) => {
  const file = await scoped(Attachment, req).findOne({ _id: id, status: 'ready', deletedAt: null });
  if (!file) throw ApiError.notFound('File not found');
  await verifyContextAccess(req, file.context);
  if (!storage.isConfigured()) throw new ApiError(503, 'STORAGE_UNAVAILABLE', 'Cloudflare R2 storage is not configured');

  return {
    downloadUrl: await storage.presignDownload(file.key, file.originalName),
    previewUrl: await storage.presignPreview(file.key),
    filename: file.originalName,
    mimeType: file.mimeType,
  };
};

exports.remove = async (req, id) => {
  const file = await scoped(Attachment, req).findOne({ _id: id, deletedAt: null });
  if (!file) throw ApiError.notFound('File not found');
  const { isManager } = await verifyContextAccess(req, file.context);
  if (String(file.uploaderId) !== String(req.user._id) && !isManager) {
    throw ApiError.forbidden('Only the uploader or a project manager can delete this file');
  }

  file.status = 'deleted';
  file.deletedAt = new Date();
  await file.save();

  if (storage.isConfigured()) await storage.deleteObject(file.key).catch(() => null);
  await Company.updateOne({ _id: req.companyId }, { $inc: { 'storage.usedBytes': -Math.abs(file.size || 0) } });
  if (file.context.type === 'task') await syncTaskAttachmentCount(req.companyId, file.context.id);
  return { deleted: true };
};
