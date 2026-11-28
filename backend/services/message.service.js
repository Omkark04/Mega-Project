const conversationService = require('./conversation.service');

exports.update = (req, id, { body }) =>
  conversationService.editMessage({
    companyId: req.companyId,
    userId: req.user._id,
    messageId: id,
    body,
  });

exports.remove = (req, id) =>
  conversationService.deleteMessage({
    companyId: req.companyId,
    userId: req.user._id,
    userRole: req.user.role,
    messageId: id,
  });
