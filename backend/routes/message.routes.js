const router = require('express').Router();
const c = require('../controllers/message.controller');
const v = require('../validators/message.validator');
const { idParam } = require('../validators/common');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { authorize, requireTenant } = require('../middleware/rbac');

router.use(authenticate, requireTenant, authorize('chat:use'));

router.patch('/:id', validate({ params: idParam, body: v.update }), c.update);
router.delete('/:id', validate({ params: idParam }), c.remove);

module.exports = router;
