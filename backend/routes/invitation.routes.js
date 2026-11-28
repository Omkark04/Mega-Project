const router = require('express').Router();
const c = require('../controllers/invitation.controller');
const v = require('../validators/invitation.validator');
const { idParam } = require('../validators/common');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { authorize, requireTenant } = require('../middleware/rbac');

router.use(authenticate, requireTenant, authorize('employee:manage'));

router.get('/', validate({ query: v.list }), c.list);
router.post('/', validate({ body: v.create }), c.create);
router.post('/:id/resend', validate({ params: idParam }), c.resend);
router.delete('/:id', validate({ params: idParam }), c.revoke);

module.exports = router;
