const router = require('express').Router();
const c = require('../controllers/company.controller');
const v = require('../validators/company.validator');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { authorize, requireTenant } = require('../middleware/rbac');

router.use(authenticate, requireTenant);

router.get('/', c.getCompany);
router.patch('/', authorize('workspace:manage'), validate({ body: v.update }), c.updateCompany);
router.post('/logo/presign', authorize('workspace:manage'), validate({ body: v.logoPresign }), c.logoPresign);
router.post('/logo/confirm', authorize('workspace:manage'), validate({ body: v.logoConfirm }), c.logoConfirm);
router.get('/activity', authorize('workspace:manage'), validate({ query: v.activity }), c.activity);

module.exports = router;
