const Notification = require('../models/Notification');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { NOTIFICATION_TYPES } = require('../config/constants');
const mail = require('./mail.service');

let io = null;
exports.setIO = (instance) => { io = instance; };

// Default email & in-app preferences per notification type
const DEFAULT_EMAIL_ENABLED = new Set([
  'task_assigned',
  'mention',
  'deadline_approaching',
  'task_overdue',
  'project_member_added',
  'project_deadline_changed',
]);

function mapToPlainObject(m) {
  if (!m) return {};
  if (m instanceof Map) return Object.fromEntries(m.entries());
  if (typeof m.toObject === 'function') return m.toObject();
  return { ...m };
}

function normalizePrefs(user) {
  const rawEmail = mapToPlainObject(user?.notificationPrefs?.email);
  const rawInApp = mapToPlainObject(user?.notificationPrefs?.inApp);
  const email = {};
  const inApp = {};
  NOTIFICATION_TYPES.forEach((t) => {
    inApp[t] = rawInApp[t] !== undefined ? Boolean(rawInApp[t]) : true;
    email[t] = rawEmail[t] !== undefined ? Boolean(rawEmail[t]) : DEFAULT_EMAIL_ENABLED.has(t);
  });
  return { email, inApp };
}
exports.normalizePrefs = normalizePrefs;

function resolveCtaPath(entity) {
  if (!entity) return '/notifications';
  if (entity.type === 'project' && entity.id) return `/projects/${entity.id}`;
  if (entity.type === 'task' && entity.projectId) return `/projects/${entity.projectId}`;
  if (entity.type === 'task') return '/tasks';
  if (entity.type === 'conversation' && entity.id) return `/messages/${entity.id}`;
  if (entity.type === 'user') return '/team';
  return '/notifications';
}

async function emitUnreadCount(companyId, userId) {
  if (!io) return;
  const unread = await Notification.countDocuments({ companyId, userId, isRead: false });
  io.to(`user:${userId}`).emit('notification:count', { unread });
}

// Persist notification, push in realtime to `user:{userId}`, and optionally deliver email via Resend.
exports.notify = async ({ companyId, userId, type, title, body, entity, actorId, dedupeKey }) => {
  const recipient = await User.findById(userId).select('name email isActive deletedAt notificationPrefs').lean();
  if (!recipient || !recipient.isActive || recipient.deletedAt) return null;

  const prefs = normalizePrefs(recipient);

  let n = null;
  if (prefs.inApp[type] !== false) {
    try {
      const created = await Notification.create({
        companyId,
        userId,
        type,
        title,
        body,
        entity,
        actorId,
        dedupeKey,
      });
      n = await Notification.findById(created._id).populate('actorId', 'name email profileImage jobTitle').lean();
    } catch (e) {
      if (e.code === 11000) return null; // duplicate dedupeKey
      throw e;
    }

    if (io) {
      io.to(`user:${userId}`).emit('notification:new', n);
      await emitUnreadCount(companyId, userId);
    }
  }

  // Optional email channel via Resend
  if (prefs.email[type] && mail.isConfigured && recipient.email) {
    mail.sendNotificationEmail({
      to: recipient.email,
      name: recipient.name,
      title,
      body,
      ctaPath: resolveCtaPath(entity),
    })
      .then(async (sent) => {
        if (sent && n) await Notification.updateOne({ _id: n._id }, { emailSent: true });
      })
      .catch(() => null);
  }

  return n;
};

exports.list = async (req, { before, limit = 30, unread, type }) => {
  const lim = Number(limit) || 30;
  const filter = { companyId: req.companyId, userId: req.user._id };
  if (unread === true) filter.isRead = false;
  if (type) filter.type = type;
  if (before) filter._id = { $lt: before };

  const [rows, unreadTotal] = await Promise.all([
    Notification.find(filter)
      .sort({ _id: -1 })
      .limit(lim + 1)
      .populate('actorId', 'name email profileImage jobTitle')
      .lean(),
    Notification.countDocuments({ companyId: req.companyId, userId: req.user._id, isRead: false }),
  ]);

  const hasMore = rows.length > lim;
  const items = hasMore ? rows.slice(0, lim) : rows;
  return {
    items,
    meta: {
      nextCursor: hasMore ? String(items[items.length - 1]._id) : null,
      unreadCount: unreadTotal,
    },
  };
};

exports.unreadCount = async (req) => {
  const unread = await Notification.countDocuments({
    companyId: req.companyId,
    userId: req.user._id,
    isRead: false,
  });
  return { unread };
};

exports.markRead = async (req, id) => {
  const n = await Notification.findOneAndUpdate(
    { _id: id, companyId: req.companyId, userId: req.user._id },
    { isRead: true, readAt: new Date() },
    { new: true },
  ).populate('actorId', 'name email profileImage jobTitle').lean();
  if (!n) throw ApiError.notFound('Notification not found');

  await emitUnreadCount(req.companyId, req.user._id);
  return n;
};

exports.readAll = async (req) => {
  const res = await Notification.updateMany(
    { companyId: req.companyId, userId: req.user._id, isRead: false },
    { isRead: true, readAt: new Date() },
  );
  await emitUnreadCount(req.companyId, req.user._id);
  return { markedCount: res.modifiedCount || 0 };
};

exports.getPreferences = async (req) => {
  const user = await User.findById(req.user._id).select('notificationPrefs').lean();
  return normalizePrefs(user);
};

exports.updatePreferences = async (req, { email, inApp }) => {
  const user = await User.findById(req.user._id);
  const current = normalizePrefs(user);
  const nextEmail = { ...current.email, ...(email || {}) };
  const nextInApp = { ...current.inApp, ...(inApp || {}) };

  user.notificationPrefs = { email: nextEmail, inApp: nextInApp };
  await user.save();
  return { email: nextEmail, inApp: nextInApp };
};
