const Company = require('../models/Company');
const Attachment = require('../models/Attachment');
const ActivityLog = require('../models/ActivityLog');
const ApiError = require('../utils/ApiError');
const { serializeCompany } = require('../utils/serializers');
const storage = require('./storage.service');
const activity = require('./activity.service');

const LOGO_MIME = ['image/png', 'image/jpeg', 'image/webp'];
const LOGO_MAX_BYTES = 2 * 1024 * 1024;
const EDITABLE = ['name', 'industry', 'website', 'size', 'timezone'];

const loadCompany = async (req) => {
  const company = await Company.findById(req.companyId);
  if (!company) throw ApiError.notFound('Company not found');
  return company;
};

exports.get = async (req) => serializeCompany(await loadCompany(req));

exports.update = async (req, body) => {
  const company = await loadCompany(req);
  const changes = [];

  EDITABLE.forEach((field) => {
    if (body[field] === undefined) return;
    const next = body[field] === '' ? undefined : body[field];
    if ((company[field] || '') !== (next || '')) {
      changes.push({ field, from: company[field], to: next });
      company[field] = next;
    }
  });
  if (body.settings && body.settings.employeeCanEditTasks !== undefined
    && company.settings.employeeCanEditTasks !== body.settings.employeeCanEditTasks) {
    changes.push({ field: 'settings.employeeCanEditTasks', from: company.settings.employeeCanEditTasks, to: body.settings.employeeCanEditTasks });
    company.settings.employeeCanEditTasks = body.settings.employeeCanEditTasks;
  }

  if (changes.length) {
    await company.save();
    activity.log({ companyId: company._id, actorId: req.user._id, action: 'company.updated', entity: { type: 'company', id: company._id }, changes });
  }
  return serializeCompany(company);
};

exports.logoPresign = async (req, { filename, mimeType, size }) => {
  if (!storage.isConfigured()) throw new ApiError(503, 'STORAGE_UNAVAILABLE', 'File storage is not configured');
  if (!LOGO_MIME.includes(mimeType)) throw new ApiError(422, 'FILE_TYPE_NOT_ALLOWED', 'Logo must be PNG, JPG or WebP');
  if (size > LOGO_MAX_BYTES) throw new ApiError(413, 'FILE_TOO_LARGE', 'Logo must be 2 MB or smaller');

  const key = storage.buildKey(req.companyId, 'logo', filename);
  const file = await Attachment.create({
    companyId: req.companyId,
    uploaderId: req.user._id,
    context: { type: 'company', id: req.companyId },
    key, originalName: filename, mimeType, size, status: 'pending',
  });
  return { fileId: file._id, uploadUrl: await storage.presignUpload(key, mimeType), headers: { 'Content-Type': mimeType } };
};

exports.logoConfirm = async (req, { fileId }) => {
  const file = await Attachment.findOne({
    _id: fileId, companyId: req.companyId, uploaderId: req.user._id, 'context.type': 'company', status: 'pending',
  });
  if (!file) throw ApiError.notFound('Upload not found');

  let head;
  try {
    head = await storage.headObject(file.key);
  } catch {
    throw ApiError.badRequest('Uploaded file not found in storage');
  }
  if (head.ContentLength > LOGO_MAX_BYTES || head.ContentType !== file.mimeType) {
    await storage.deleteObject(file.key).catch(() => null);
    file.status = 'deleted';
    await file.save();
    throw new ApiError(422, 'FILE_TYPE_NOT_ALLOWED', 'Uploaded file did not pass validation');
  }

  const company = await loadCompany(req);
  const oldKey = company.logo && company.logo.key;
  let freed = 0;
  if (oldKey) {
    const old = await Attachment.findOneAndUpdate({ companyId: company._id, key: oldKey }, { status: 'deleted', deletedAt: new Date() });
    freed = (old && old.size) || 0;
    await storage.deleteObject(oldKey).catch(() => null);
  }

  file.status = 'ready';
  file.size = head.ContentLength;
  await file.save();

  company.logo = { key: file.key };
  company.storage.usedBytes = Math.max(0, (company.storage.usedBytes || 0) - freed + file.size);
  await company.save();

  activity.log({ companyId: company._id, actorId: req.user._id, action: 'company.logo_updated', entity: { type: 'company', id: company._id } });
  return serializeCompany(company);
};

exports.activity = async (req, { before, limit }) => {
  const filter = { companyId: req.companyId };
  if (before) filter._id = { $lt: before };
  const rows = await ActivityLog.find(filter).sort({ _id: -1 }).limit(limit + 1).populate('actorId', 'name profileImage').lean();
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  return { items, nextCursor: hasMore ? items[items.length - 1]._id : null };
};
