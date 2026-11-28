const router = require('express').Router();

router.use('/auth', require('./auth.routes'));
router.use('/admin', require('./admin.routes'));
router.use('/company', require('./company.routes'));
router.use('/departments', require('./department.routes'));
router.use('/employees', require('./employee.routes'));
router.use('/invitations', require('./invitation.routes'));
router.use('/projects', require('./project.routes'));
router.use('/', require('./task.routes'));
router.use('/', require('./subtask.routes'));
router.use('/', require('./comment.routes'));
router.use('/files', require('./file.routes'));
router.use('/conversations', require('./conversation.routes'));
router.use('/messages', require('./message.routes'));
router.use('/presence', require('./presence.routes'));
router.use('/notifications', require('./notification.routes'));
router.use('/analytics', require('./analytics.routes'));
router.use('/ai', require('./ai.routes'));

module.exports = router;
