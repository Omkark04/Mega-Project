const router = require('express').Router();
const c = require('../controllers/notification.controller');
const v = require('../validators/notification.validator');
const { idParam } = require('../validators/common');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { authorize, requireTenant } = require('../middleware/rbac');

router.use(authenticate, requireTenant, authorize('notification:use'));

router.get('/', validate({ query: v.list }), c.list);
router.get('/unread-count', c.unreadCount);
router.post('/read-all', c.readAll);
router.get('/preferences', c.getPreferences);
router.patch('/preferences', validate({ body: v.updatePreferences }), c.updatePreferences);
router.patch('/:id/read', validate({ params: idParam }), c.markRead);

module.exports = router;
