const presenceService = require('../services/presence.service');

module.exports = (io, socket) => {
  presenceService.registerSocket(io, socket);
};
