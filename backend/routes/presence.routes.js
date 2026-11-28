const router = require('express').Router();
const c = require('../controllers/presence.controller');
const { authenticate } = require('../middleware/auth');
const { authorize, requireTenant } = require('../middleware/rbac');

router.get('/', authenticate, requireTenant, authorize('chat:use'), c.online);

module.exports = router;
