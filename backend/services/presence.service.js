const User = require('../models/User');

// companyId -> Map(userId -> activeSocketCount)
const companySockets = new Map();
// userId -> pending offline timer (10s grace for page reloads)
const offlineTimers = new Map();

function getCompanyMap(companyId) {
  const key = String(companyId);
  if (!companySockets.has(key)) companySockets.set(key, new Map());
  return companySockets.get(key);
}

exports.getOnlineUserIds = (companyId) => {
  if (!companyId) return [];
  const map = companySockets.get(String(companyId));
  return map ? [...map.keys()] : [];
};

exports.isUserOnline = (companyId, userId) => {
  if (!companyId || !userId) return false;
  const map = companySockets.get(String(companyId));
  return !!(map && map.get(String(userId)) > 0);
};

exports.online = async (req) => {
  const onlineUserIds = exports.getOnlineUserIds(req.companyId);
  return { onlineUserIds };
};

exports.registerSocket = (io, socket) => {
  const { userId, companyId } = socket.data;
  if (!companyId) return;

  const uid = String(userId);
  const cid = String(companyId);
  const map = getCompanyMap(cid);

  if (offlineTimers.has(uid)) {
    clearTimeout(offlineTimers.get(uid));
    offlineTimers.delete(uid);
  }

  const prev = map.get(uid) || 0;
  map.set(uid, prev + 1);
  if (prev === 0) {
    io.to(`company:${cid}`).emit('presence:update', { userId: uid, status: 'online' });
  }

  socket.emit('presence:snapshot', { onlineUserIds: [...map.keys()] });

  socket.on('presence:heartbeat', () => {
    socket.emit('presence:ack', { ts: Date.now() });
  });

  socket.on('disconnect', () => {
    const left = (map.get(uid) || 1) - 1;
    if (left <= 0) {
      map.delete(uid);
      const timer = setTimeout(async () => {
        offlineTimers.delete(uid);
        if ((map.get(uid) || 0) === 0) {
          const lastSeenAt = new Date();
          io.to(`company:${cid}`).emit('presence:update', { userId: uid, status: 'offline', lastSeenAt });
          await User.updateOne({ _id: uid }, { lastSeenAt }).catch(() => null);
        }
      }, 3000);
      if (timer.unref) timer.unref();
      offlineTimers.set(uid, timer);
    } else {
      map.set(uid, left);
    }
  });
};
