const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const Attachment = require('../models/Attachment');
const User = require('../models/User');
const Project = require('../models/Project');
const ProjectMember = require('../models/ProjectMember');
const ApiError = require('../utils/ApiError');
const { scoped } = require('../utils/tenant');
const { ROLES } = require('../config/constants');
const presenceService = require('./presence.service');
const notifications = require('./notification.service');
const storage = require('./storage.service');

let ioInstance = null;
exports.setIO = (io) => { ioInstance = io; };

const emitToConversation = (conversationId, event, payload) => {
  if (ioInstance) ioInstance.to(`conversation:${conversationId}`).emit(event, payload);
};
const emitToUser = (userId, event, payload) => {
  if (ioInstance) ioInstance.to(`user:${userId}`).emit(event, payload);
};

const directKeyOf = (companyId, u1, u2) => {
  const [a, b] = [String(u1), String(u2)].sort();
  return `${companyId}:${a}_${b}`;
};

const populateConversation = (q) =>
  q
    .populate('participants.userId', 'name email profileImage jobTitle role lastSeenAt isActive')
    .populate('projectId', 'name key status')
    .populate('lastMessage.senderId', 'name');

const populateMessage = (q) =>
  q
    .populate('senderId', 'name email profileImage jobTitle role')
    .populate('attachments', 'originalName mimeType size key status')
    .populate({ path: 'replyTo', select: 'body senderId type createdAt', populate: { path: 'senderId', select: 'name' } });

async function attachFileUrls(messages) {
  const list = Array.isArray(messages) ? messages : [messages];
  await Promise.all(
    list.map(async (msg) => {
      if (!msg?.attachments?.length) return;
      await Promise.all(
        msg.attachments.map(async (att) => {
          if (!att?.key) return;
          if (!att.previewUrl) {
            att.previewUrl = await storage.presignPreview(att.key).catch(() => null);
          }
          if (!att.url) {
            att.url = att.previewUrl || (await storage.resolveFileUrl(att.key).catch(() => null));
          }
        }),
      );
    }),
  );
  return messages;
}

// Ensure project conversation exists and caller (if project member or admin) is in its participants list
async function syncProjectConversationsForUser(req) {
  const filter = { companyId: req.companyId, deletedAt: null };
  let projects;
  if (req.user.role === ROLES.COMPANY_ADMIN) {
    projects = await Project.find(filter).select('_id name managerId conversationId').lean();
  } else {
    const memberships = await ProjectMember.find({ companyId: req.companyId, userId: req.user._id }).select('projectId').lean();
    const ids = memberships.map((m) => m.projectId);
    projects = await Project.find({ ...filter, $or: [{ _id: { $in: ids } }, { managerId: req.user._id }] })
      .select('_id name managerId conversationId').lean();
  }

  for (const p of projects) {
    let conv = await Conversation.findOne({ companyId: req.companyId, projectId: p._id, type: 'project' });
    if (!conv) {
      conv = await Conversation.create({
        companyId: req.companyId,
        type: 'project',
        name: p.name,
        projectId: p._id,
        createdBy: p.managerId || req.user._id,
        participants: [{ userId: req.user._id, role: 'member', joinedAt: new Date() }],
      });
      await Project.updateOne({ _id: p._id }, { conversationId: conv._id });
    } else if (!conv.participants.some((pt) => String(pt.userId) === String(req.user._id))) {
      await Conversation.updateOne(
        { _id: conv._id, 'participants.userId': { $ne: req.user._id } },
        { $push: { participants: { userId: req.user._id, role: 'member', joinedAt: new Date() } } },
      );
    }
  }
}

async function computeUnreadCount(companyId, conversation, userId) {
  const me = (conversation.participants || []).find((p) => String(p.userId?._id || p.userId) === String(userId));
  if (!me) return 0;
  const filter = { companyId, conversationId: conversation._id, deletedAt: null, senderId: { $ne: userId } };
  if (me.lastReadMessageId) filter._id = { $gt: me.lastReadMessageId };
  return Message.countDocuments(filter);
}

async function loadConversationForParticipant(companyId, userId, conversationId) {
  const conv = await Conversation.findOne({ _id: conversationId, companyId, 'participants.userId': userId });
  if (!conv) throw ApiError.notFound('Conversation not found');
  return conv;
}
exports.loadConversationForParticipant = loadConversationForParticipant;

exports.list = async (req) => {
  await syncProjectConversationsForUser(req);
  const convs = await populateConversation(
    scoped(Conversation, req)
      .find({ 'participants.userId': req.user._id })
      .sort({ 'lastMessage.at': -1, updatedAt: -1 }),
  ).lean();

  const items = await Promise.all(
    convs.map(async (c) => ({
      ...c,
      unreadCount: await computeUnreadCount(req.companyId, c, req.user._id),
    })),
  );
  return items;
};

exports.get = async (req, id) => {
  await loadConversationForParticipant(req.companyId, req.user._id, id);
  const c = await populateConversation(scoped(Conversation, req).findById(id)).lean();
  return { ...c, unreadCount: await computeUnreadCount(req.companyId, c, req.user._id) };
};

exports.create = async (req, { type, participantIds = [], name }) => {
  const uniqueIds = [...new Set(participantIds.map(String))].filter((id) => id !== String(req.user._id));
  if (type === 'direct') {
    if (uniqueIds.length !== 1) throw ApiError.badRequest('Direct chat requires exactly one other participant');
    const peer = await scoped(User, req).findOne({ _id: uniqueIds[0], isActive: true, deletedAt: null });
    if (!peer) throw ApiError.badRequest('Participant not found in your company');

    const directKey = directKeyOf(req.companyId, req.user._id, peer._id);
    let conv = await scoped(Conversation, req).findOne({ directKey });
    if (!conv) {
      conv = await scoped(Conversation, req).create({
        type: 'direct',
        directKey,
        createdBy: req.user._id,
        participants: [
          { userId: req.user._id, role: 'member', joinedAt: new Date() },
          { userId: peer._id, role: 'member', joinedAt: new Date() },
        ],
      });
    }
    return exports.get(req, conv._id);
  }

  if (type === 'group') {
    if (!name || name.trim().length < 2) throw ApiError.badRequest('Group name is required');
    if (uniqueIds.length < 1) throw ApiError.badRequest('Select at least one participant for a group chat');
    const peers = await scoped(User, req).find({ _id: { $in: uniqueIds }, isActive: true, deletedAt: null }).select('_id').lean();
    if (peers.length !== uniqueIds.length) throw ApiError.badRequest('One or more participants were not found in your company');

    const conv = await scoped(Conversation, req).create({
      type: 'group',
      name: name.trim(),
      createdBy: req.user._id,
      participants: [
        { userId: req.user._id, role: 'admin', joinedAt: new Date() },
        ...peers.map((p) => ({ userId: p._id, role: 'member', joinedAt: new Date() })),
      ],
    });
    const full = await exports.get(req, conv._id);
    conv.participants.forEach((pt) => emitToUser(pt.userId, 'conversation:updated', full));
    return full;
  }

  throw ApiError.badRequest('Invalid conversation type');
};

function assertCanManageGroup(req, conv) {
  if (conv.type !== 'group') throw ApiError.badRequest('Only group conversations can be modified directly');
  const me = conv.participants.find((p) => String(p.userId) === String(req.user._id));
  if (req.user.role !== ROLES.COMPANY_ADMIN && (!me || me.role !== 'admin')) {
    throw ApiError.forbidden('Only a group admin can modify this group');
  }
}

exports.update = async (req, id, { name }) => {
  const conv = await loadConversationForParticipant(req.companyId, req.user._id, id);
  assertCanManageGroup(req, conv);
  conv.name = name.trim();
  await conv.save();
  const full = await exports.get(req, conv._id);
  emitToConversation(conv._id, 'conversation:updated', full);
  return full;
};

exports.addParticipant = async (req, id, { userId }) => {
  const conv = await loadConversationForParticipant(req.companyId, req.user._id, id);
  assertCanManageGroup(req, conv);
  const user = await scoped(User, req).findOne({ _id: userId, isActive: true, deletedAt: null });
  if (!user) throw ApiError.badRequest('Employee not found in your company');

  if (!conv.participants.some((p) => String(p.userId) === String(user._id))) {
    conv.participants.push({ userId: user._id, role: 'member', joinedAt: new Date() });
    await conv.save();
  }
  const full = await exports.get(req, conv._id);
  emitToConversation(conv._id, 'conversation:updated', full);
  emitToUser(user._id, 'conversation:updated', full);
  return full;
};

exports.removeParticipant = async (req, id, userId) => {
  const conv = await loadConversationForParticipant(req.companyId, req.user._id, id);
  const isSelf = String(userId) === String(req.user._id);
  if (!isSelf) assertCanManageGroup(req, conv);
  if (conv.type !== 'group') throw ApiError.badRequest('Cannot remove participants from this conversation');

  conv.participants = conv.participants.filter((p) => String(p.userId) !== String(userId));
  await conv.save();
  const full = await populateConversation(scoped(Conversation, req).findById(conv._id)).lean();
  emitToConversation(conv._id, 'conversation:updated', full);
  return { removed: true };
};

exports.listMessages = async (req, id, { before, after, limit = 40 }) => {
  const conv = await loadConversationForParticipant(req.companyId, req.user._id, id);
  const filter = { companyId: req.companyId, conversationId: conv._id };
  if (before) filter._id = { $lt: before };
  if (after) filter._id = { ...(filter._id || {}), $gt: after };

  const rows = await populateMessage(Message.find(filter).sort({ _id: -1 }).limit(limit + 1)).lean();
  const hasMore = rows.length > limit;
  const slice = hasMore ? rows.slice(0, limit) : rows;
  const items = slice.reverse();
  await attachFileUrls(items);
  return { items, nextCursor: hasMore ? String(slice[0]._id) : null };
};

// Shared message creation path for both Socket.IO (`message:send`) and REST (`POST /conversations/:id/messages`).
exports.createMessage = async ({ companyId, sender, conversationId, body, attachmentIds = [], replyTo, clientMessageId }) => {
  const conv = await loadConversationForParticipant(companyId, sender._id || sender.id, conversationId);
  const senderId = sender._id || sender.id;

  const cleanBody = (body || '').trim();
  if (!cleanBody && (!attachmentIds || attachmentIds.length === 0)) {
    throw ApiError.badRequest('Message body or attachment is required');
  }

  // Idempotent retry protection
  if (clientMessageId) {
    const existing = await populateMessage(
      Message.findOne({ companyId, conversationId: conv._id, senderId, clientMessageId }),
    ).lean();
    if (existing) {
      await attachFileUrls(existing);
      return existing;
    }
  }

  let validAttachments = [];
  if (attachmentIds && attachmentIds.length > 0) {
    const files = await Attachment.find({ _id: { $in: attachmentIds }, companyId, status: 'ready', deletedAt: null }).select('_id originalName').lean();
    validAttachments = files.map((f) => f._id);
  }

  const msg = await Message.create({
    companyId,
    conversationId: conv._id,
    senderId,
    type: validAttachments.length > 0 && !cleanBody ? 'file' : 'text',
    body: cleanBody,
    attachments: validAttachments,
    replyTo: replyTo || undefined,
    deliveredTo: [senderId],
    readBy: [{ userId: senderId, at: new Date() }],
    clientMessageId: clientMessageId || undefined,
  });

  const preview = cleanBody ? cleanBody.slice(0, 120) : 'Sent an attachment';
  conv.lastMessage = { messageId: msg._id, senderId, preview, at: msg.createdAt };
  const senderEntry = conv.participants.find((p) => String(p.userId) === String(senderId));
  if (senderEntry) {
    senderEntry.lastReadMessageId = msg._id;
    senderEntry.lastReadAt = new Date();
  }
  await conv.save();

  const full = await populateMessage(Message.findById(msg._id)).lean();
  await attachFileUrls(full);
  emitToConversation(conv._id, 'message:new', full);

  // Notify participants + update their conversation list summary / unread badge
  const summary = await populateConversation(Conversation.findById(conv._id)).lean();
  for (const pt of conv.participants) {
    const uid = String(pt.userId);
    const unread = uid === String(senderId) ? 0 : await computeUnreadCount(companyId, conv, pt.userId);
    emitToUser(uid, 'conversation:updated', { ...summary, unreadCount: unread });
    emitToUser(uid, 'unread:update', { conversationId: conv._id, count: unread });

    if (uid !== String(senderId) && !pt.muted && !presenceService.isUserOnline(companyId, uid)) {
      notifications.notify({
        companyId,
        userId: pt.userId,
        type: 'chat_message',
        actorId: senderId,
        title: conv.type === 'direct' ? `New message from ${sender.name || 'Teammate'}` : `New message in ${conv.name || 'Chat'}`,
        body: preview,
        entity: { type: 'conversation', id: conv._id, projectId: conv.projectId },
      }).catch(() => null);
    }
  }

  return full;
};

exports.sendMessage = async (req, id, body) =>
  exports.createMessage({
    companyId: req.companyId,
    sender: req.user,
    conversationId: id,
    ...body,
  });

exports.markRead = async (req, id, { lastReadMessageId }) => {
  return exports.markConversationRead({
    companyId: req.companyId,
    userId: req.user._id,
    conversationId: id,
    lastReadMessageId,
  });
};

exports.markConversationRead = async ({ companyId, userId, conversationId, lastReadMessageId }) => {
  const conv = await loadConversationForParticipant(companyId, userId, conversationId);
  let targetId = lastReadMessageId;
  if (!targetId) {
    const latest = await Message.findOne({ companyId, conversationId: conv._id, deletedAt: null }).sort({ _id: -1 }).select('_id').lean();
    targetId = latest && latest._id;
  }
  if (!targetId) return { lastReadMessageId: null };

  const now = new Date();
  const pt = conv.participants.find((p) => String(p.userId) === String(userId));
  if (pt) {
    pt.lastReadMessageId = targetId;
    pt.lastReadAt = now;
    await conv.save();
  }

  if (conv.participants.length <= 20) {
    await Message.updateMany(
      { companyId, conversationId: conv._id, _id: { $lte: targetId }, 'readBy.userId': { $ne: userId } },
      { $push: { readBy: { userId, at: now } } },
    );
  }

  const receipt = { conversationId: conv._id, userId, lastReadMessageId: targetId, at: now };
  emitToConversation(conv._id, 'message:receipt', receipt);
  emitToUser(userId, 'unread:update', { conversationId: conv._id, count: 0 });
  return receipt;
};

exports.markDelivered = async ({ companyId, userId, conversationId, messageId }) => {
  await loadConversationForParticipant(companyId, userId, conversationId);
  await Message.updateOne(
    { _id: messageId, companyId, conversationId },
    { $addToSet: { deliveredTo: userId } },
  );
  return { conversationId, messageId, userId };
};

exports.editMessage = async ({ companyId, userId, messageId, body }) => {
  const msg = await Message.findOne({ _id: messageId, companyId, deletedAt: null });
  if (!msg) throw ApiError.notFound('Message not found');
  if (String(msg.senderId) !== String(userId)) throw ApiError.forbidden('You can only edit your own messages');

  msg.body = body.trim();
  msg.editedAt = new Date();
  await msg.save();

  const full = await populateMessage(Message.findById(msg._id)).lean();
  emitToConversation(msg.conversationId, 'message:updated', full);
  return full;
};

exports.deleteMessage = async ({ companyId, userId, userRole, messageId }) => {
  const msg = await Message.findOne({ _id: messageId, companyId, deletedAt: null });
  if (!msg) throw ApiError.notFound('Message not found');
  if (String(msg.senderId) !== String(userId) && userRole !== ROLES.COMPANY_ADMIN) {
    throw ApiError.forbidden('You can only delete your own messages');
  }

  msg.deletedAt = new Date();
  msg.body = '';
  msg.attachments = [];
  await msg.save();

  const payload = { messageId: msg._id, conversationId: msg.conversationId, deletedAt: msg.deletedAt };
  emitToConversation(msg.conversationId, 'message:deleted', payload);
  return payload;
};
