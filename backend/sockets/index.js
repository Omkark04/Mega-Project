const { Server } = require('socket.io');
const env = require('../config/env');
const logger = require('../utils/logger');
const { verifyAccessToken } = require('../utils/tokens');
const User = require('../models/User');
const notificationService = require('../services/notification.service');
const conversationService = require('../services/conversation.service');
const projectAccess = require('../utils/projectAccess');
const registerPresence = require('./presence');
const registerChat = require('./chat');
const registerBoard = require('./board');

function initSockets(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: env.CLIENT_URL.split(','), credentials: true },
    maxHttpBufferSize: 64 * 1024,
  });
  // TODO (multi-instance): io.adapter(createAdapter(pub, sub)) from @socket.io/redis-adapter

  io.use(async (socket, next) => {
    try {
      const payload = verifyAccessToken(socket.handshake.auth?.token);
      const user = await User.findById(payload.sub);
      if (!user || !user.isActive || user.tokenVersion !== payload.tokenVersion) throw new Error('inactive');
      socket.data = { userId: user._id.toString(), companyId: user.companyId?.toString() || null, role: user.role };
      next();
    } catch (e) {
      next(new Error('UNAUTHENTICATED'));
    }
  });

  io.on('connection', (socket) => {
    const { userId, companyId } = socket.data;
    socket.join(`user:${userId}`);
    if (companyId) socket.join(`company:${companyId}`);
    logger.debug({ userId }, 'socket connected');

    registerPresence(io, socket);
    registerChat(io, socket);
    registerBoard(io, socket);
  });

  notificationService.setIO(io);
  conversationService.setIO(io);
  projectAccess.setIO(io);
  return io;
}

module.exports = { initSockets };
