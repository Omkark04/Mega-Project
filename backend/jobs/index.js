const cron = require('node-cron');
const Task = require('../models/Task');
const Project = require('../models/Project');
const Attachment = require('../models/Attachment');
const Invitation = require('../models/Invitation');
const notifications = require('../services/notification.service');
const storage = require('../services/storage.service');
const logger = require('../utils/logger');

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

// 1. Scan tasks due within 24 hours & overdue tasks; send deduplicated notifications to assignees & project managers.
async function runDeadlineAndOverdueSweep() {
  const now = new Date();
  const in24h = new Date(now.getTime() + DAY);
  const dateBucket = now.toISOString().slice(0, 10);

  // Approaching deadlines (due between now and +24h)
  const approaching = await Task.find({
    deletedAt: null,
    status: { $ne: 'completed' },
    dueDate: { $gte: now, $lte: in24h },
  }).select('_id companyId projectId title dueDate assignees').lean();

  for (const t of approaching) {
    const project = await Project.findById(t.projectId).select('name').lean();
    for (const uid of t.assignees || []) {
      await notifications.notify({
        companyId: t.companyId,
        userId: uid,
        type: 'deadline_approaching',
        title: `Deadline approaching: ${t.title}`,
        body: `Due on ${new Date(t.dueDate).toISOString().slice(0, 10)}${project ? ` · ${project.name}` : ''}`,
        entity: { type: 'task', id: t._id, projectId: t.projectId },
        dedupeKey: `approaching:${t._id}:${dateBucket}`,
      }).catch(() => null);
    }
  }

  // Overdue tasks (due < now and not completed)
  const overdue = await Task.find({
    deletedAt: null,
    status: { $ne: 'completed' },
    dueDate: { $lt: now },
  }).select('_id companyId projectId title dueDate assignees').lean();

  for (const t of overdue) {
    const project = await Project.findById(t.projectId).select('name managerId').lean();
    const recipients = new Set((t.assignees || []).map(String));
    if (project?.managerId) recipients.add(String(project.managerId));

    for (const uid of recipients) {
      await notifications.notify({
        companyId: t.companyId,
        userId: uid,
        type: 'task_overdue',
        title: `Task overdue: ${t.title}`,
        body: `Was due ${new Date(t.dueDate).toISOString().slice(0, 10)}${project ? ` · ${project.name}` : ''}`,
        entity: { type: 'task', id: t._id, projectId: t.projectId },
        dedupeKey: `overdue:${t._id}`,
      }).catch(() => null);
    }
  }
  return { approaching: approaching.length, overdue: overdue.length };
}

// 2. Purge unconfirmed pending uploads older than 1 hour.
async function purgePendingUploads() {
  const cutoff = new Date(Date.now() - HOUR);
  const stale = await Attachment.find({ status: 'pending', createdAt: { $lt: cutoff } }).select('_id key').lean();
  for (const f of stale) {
    if (storage.isConfigured()) await storage.deleteObject(f.key).catch(() => null);
    await Attachment.deleteOne({ _id: f._id });
  }
  return stale.length;
}

// 3. Mark expired invitations.
async function expireInvitations() {
  const res = await Invitation.updateMany(
    { status: 'pending', expiresAt: { $lte: new Date() } },
    { status: 'expired' },
  );
  return res.modifiedCount || 0;
}

exports.runDeadlineAndOverdueSweep = runDeadlineAndOverdueSweep;
exports.purgePendingUploads = purgePendingUploads;
exports.expireInvitations = expireInvitations;

exports.startJobs = () => {
  cron.schedule('0 * * * *', () =>
    runDeadlineAndOverdueSweep().catch((err) => logger.error({ err }, 'Deadline sweep failed')));
  cron.schedule('*/30 * * * *', () =>
    purgePendingUploads().catch((err) => logger.error({ err }, 'Pending upload cleanup failed')));
  cron.schedule('0 3 * * *', () =>
    expireInvitations().catch((err) => logger.error({ err }, 'Invitation expiry sweep failed')));
};
