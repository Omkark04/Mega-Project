const User = require('../models/User');
const conversationService = require('../services/conversation.service');

// Per-socket sliding window rate limiter: max 20 messages per 10 seconds
const WINDOW_MS = 10 * 1000;
const MAX_MESSAGES = 20;

module.exports = (io, socket) => {
  const sendTimestamps = [];
  const typingTimers = new Map(); // conversationId -> timer

  function checkRateLimit() {
    const now = Date.now();
    while (sendTimestamps.length && now - sendTimestamps[0] > WINDOW_MS) sendTimestamps.shift();
    if (sendTimestamps.length >= MAX_MESSAGES) return false;
    sendTimestamps.push(now);
    return true;
  }

  function clearTyping(conversationId) {
    const key = String(conversationId);
    if (typingTimers.has(key)) {
      clearTimeout(typingTimers.get(key));
      typingTimers.delete(key);
    }
  }

  socket.on('conversation:join', async ({ conversationId } = {}, ack) => {
    try {
      const { userId, companyId } = socket.data;
      if (!companyId || !conversationId) {
        return ack?.({ ok: false, error: { code: 'VALIDATION_ERROR', message: 'conversationId is required' } });
      }
      await conversationService.loadConversationForParticipant(companyId, userId, conversationId);
      socket.join(`conversation:${conversationId}`);
      return ack?.({ ok: true, data: { conversationId } });
    } catch (e) {
      return ack?.({ ok: false, error: { code: e.code || 'NOT_FOUND', message: e.message || 'Cannot join conversation' } });
    }
  });

  socket.on('conversation:leave', ({ conversationId } = {}, ack) => {
    if (conversationId) {
      clearTyping(conversationId);
      socket.leave(`conversation:${conversationId}`);
    }
    ack?.({ ok: true });
  });

  socket.on('message:send', async (payload = {}, ack) => {
    try {
      if (!checkRateLimit()) {
        return ack?.({ ok: false, error: { code: 'RATE_LIMITED', message: 'Sending messages too quickly' } });
      }
      const { userId, companyId } = socket.data;
      if (!companyId) return ack?.({ ok: false, error: { code: 'FORBIDDEN', message: 'Tenant required' } });

      clearTyping(payload.conversationId);
      socket.to(`conversation:${payload.conversationId}`).emit('typing', {
        conversationId: payload.conversationId, userId, isTyping: false,
      });

      const sender = await User.findById(userId).select('name email profileImage').lean();
      const message = await conversationService.createMessage({
        companyId,
        sender: sender || { _id: userId },
        conversationId: payload.conversationId,
        body: payload.body,
        attachmentIds: payload.attachmentIds,
        replyTo: payload.replyTo,
        clientMessageId: payload.clientMessageId,
      });
      return ack?.({ ok: true, data: message });
    } catch (e) {
      return ack?.({ ok: false, error: { code: e.code || 'INTERNAL_ERROR', message: e.message || 'Could not send message' } });
    }
  });

  socket.on('message:edit', async ({ messageId, body } = {}, ack) => {
    try {
      const { userId, companyId } = socket.data;
      const updated = await conversationService.editMessage({ companyId, userId, messageId, body });
      return ack?.({ ok: true, data: updated });
    } catch (e) {
      return ack?.({ ok: false, error: { code: e.code || 'INTERNAL_ERROR', message: e.message } });
    }
  });

  socket.on('message:delete', async ({ messageId } = {}, ack) => {
    try {
      const { userId, companyId, role } = socket.data;
      const deleted = await conversationService.deleteMessage({ companyId, userId, userRole: role, messageId });
      return ack?.({ ok: true, data: deleted });
    } catch (e) {
      return ack?.({ ok: false, error: { code: e.code || 'INTERNAL_ERROR', message: e.message } });
    }
  });

  socket.on('typing:start', ({ conversationId } = {}) => {
    if (!conversationId) return;
    const { userId } = socket.data;
    socket.to(`conversation:${conversationId}`).emit('typing', { conversationId, userId, isTyping: true });
    clearTyping(conversationId);
    const timer = setTimeout(() => {
      typingTimers.delete(String(conversationId));
      socket.to(`conversation:${conversationId}`).emit('typing', { conversationId, userId, isTyping: false });
    }, 5000);
    if (timer.unref) timer.unref();
    typingTimers.set(String(conversationId), timer);
  });

  socket.on('typing:stop', ({ conversationId } = {}) => {
    if (!conversationId) return;
    clearTyping(conversationId);
    socket.to(`conversation:${conversationId}`).emit('typing', {
      conversationId, userId: socket.data.userId, isTyping: false,
    });
  });

  socket.on('message:delivered', async ({ conversationId, messageId } = {}, ack) => {
    try {
      const { userId, companyId } = socket.data;
      const res = await conversationService.markDelivered({ companyId, userId, conversationId, messageId });
      return ack?.({ ok: true, data: res });
    } catch (e) {
      return ack?.({ ok: false, error: { code: e.code || 'INTERNAL_ERROR', message: e.message } });
    }
  });

  socket.on('message:read', async ({ conversationId, lastReadMessageId } = {}, ack) => {
    try {
      const { userId, companyId } = socket.data;
      const receipt = await conversationService.markConversationRead({ companyId, userId, conversationId, lastReadMessageId });
      return ack?.({ ok: true, data: receipt });
    } catch (e) {
      return ack?.({ ok: false, error: { code: e.code || 'INTERNAL_ERROR', message: e.message } });
    }
  });

  socket.on('disconnect', () => {
    typingTimers.forEach((t) => clearTimeout(t));
    typingTimers.clear();
  });
};
